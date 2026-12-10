import { Injectable, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Floor } from '../interfaces/floor.interface';
import { Observable, forkJoin } from 'rxjs'; // Import forkJoin
import { catchError, retry, throwError, map, tap, concatMap } from 'rxjs'; // Import concatMap
import { Seat } from '../interfaces/seat.interface';
import { Room } from '../interfaces/room.interface';
import { environment } from '../../environments/environment';
import { RoomService } from './room.service'; // Import RoomService

/**
 * Service responsible for managing floor data and seat occupancy state.
 * Uses Angular's signals for reactive state management and HttpClient for API communication.
 */
@Injectable({
  providedIn: 'root'
})
export class FloorService {
  /** Base URL for the API endpoints */
  private readonly apiUrl = environment.apiBaseUrl;

  /** Signal holding the currently selected floor's data */
  private readonly selectedFloorSignal = signal<Floor | null>(null);

  /** Signal holding the list of all available floors */
  private readonly floorsSignal = signal<Floor[]>([]);

  constructor(
    private readonly http: HttpClient,
    private readonly roomService: RoomService // Inject RoomService
  ) {
    // Load the list of floors when the service is initialized
    this.loadFloors();
  }

  /**
   * Returns a readonly signal of the currently selected floor
   * @returns A readonly signal containing the current floor data or null if no floor is selected
   */
  get selectedFloor() {
    return this.selectedFloorSignal.asReadonly();
  }

  /**
   * Returns a readonly signal of all available floors
   * @returns A readonly signal containing the array of all floors
   */
  get floors() {
    return this.floorsSignal.asReadonly();
  }

  /**
   * Handles HTTP errors and provides consistent error reporting
   * @param error The HTTP error response
   * @returns An observable that emits the error message
   */
  private handleError(error: HttpErrorResponse) {
    console.error('An error occurred:', error);
    if (error.status === 0) {
      // Client-side or network error occurred
      console.error('Client-side error:', error.error);
    } else {
      // Backend returned an unsuccessful response code
      console.error(`Backend returned code ${error.status}, body was:`, error.error);
    }
    return throwError(() => new Error('Something went wrong; please try again later.'));
  }

  /**
   * Fetches the list of all available floors from the API
   * Updates the floorsSignal with the retrieved data
   */
  private loadFloors() {
    this.getFloors$().subscribe({
      next: (floors) => this.floorsSignal.set(floors),
      error: () => this.floorsSignal.set([])
    });
  }

  /**
   * Exposes an Observable to fetch all floors
   */
  getFloors$(): Observable<Floor[]> {
    return this.http.get<Floor[]>(`${this.apiUrl}/floors`, {
      headers: { 'Accept': 'application/json' },
      withCredentials: true
    }).pipe(
      retry(1),
      catchError(this.handleError),
      map((floors) => [...floors].sort((a, b) => a.floorNumber - b.floorNumber))
    );
  }

  /**
   * Loads detailed information for a specific floor
   * @param floorId The ID of the floor to load
   * Updates the selectedFloorSignal with the retrieved floor data
   */
  loadFloor(floorId: number, force = false): Promise<void> {
    // Deprecated shim: prefer selectFloor$(floorId).toPromise() pattern in components
    return new Promise((resolve, reject) => {
      this.selectFloor$(floorId, force).subscribe({
        next: () => resolve(),
        error: (error: HttpErrorResponse) => {
          this.selectedFloorSignal.set(null);
          reject(error);
        }
      });
    });
  }

  /**
   * Fetch a specific floor with embedded relations as an Observable
   */
  getFloor$(floorId: number): Observable<Floor> {
    return this.http.get<Floor>(`${this.apiUrl}/floors/${floorId}/embed`, {
      headers: { 'Accept': 'application/json' },
      withCredentials: true
    }).pipe(
      retry(1),
      catchError(this.handleError),
      map((floor) => this.normalizeFloor(floor))
    );
  }

  /**
   * Fetch and set selected floor as a side-effect; returns the stream for composition
   */
  selectFloor$(floorId: number, force = false): Observable<Floor> {
    const currentFloor = this.selectedFloorSignal();
    if (!force && currentFloor && currentFloor.id === floorId) {
      return new Observable(subscriber => {
        subscriber.next(currentFloor);
        subscriber.complete();
      });
    }
    
    return this.getFloor$(floorId).pipe(
      tap((floor) => this.selectedFloorSignal.set(floor))
    );
  }

  /**
   * Normalize incoming floor data (sorting, etc.)
   */
  private normalizeFloor(floor: Floor): Floor {
    const sortedRooms: Room[] = [...floor.rooms].sort((a, b) => {
      const aNum = Number.parseInt(a.roomNumber as unknown as string);
      const bNum = Number.parseInt(b.roomNumber as unknown as string);
      return aNum - bNum;
    });

    // Also sort seats within each room
    const roomsWithSortedSeats = sortedRooms.map(room => {
      if (room.seats) {
        const sortedSeats = [...room.seats].sort((a, b) =>
          a.seatNumber.localeCompare(b.seatNumber, undefined, { numeric: true, sensitivity: 'base' })
        );
        return { ...room, seats: sortedSeats };
      }
      return room;
    });

    return { ...floor, rooms: roomsWithSortedSeats };
  }

  /**
   * Deletes a floor by its ID.
   * First deletes all rooms associated with the floor, then deletes the floor itself.
   * @param floorToDelete The floor object to delete.
   * @returns An Observable that emits when the deletion is complete.
   */
  deleteFloor(floorToDelete: Floor): Observable<void> {
    console.log('FloorService.deleteFloor called for:', floorToDelete); // Log 1

    if (floorToDelete.rooms.length === 0) {
      console.log('No rooms found, directly deleting floor:', floorToDelete.id); // New Log A
      return this.http.delete<void>(`${this.apiUrl}/floors/${floorToDelete.id}`, {
        withCredentials: true
      }).pipe(
        tap(() => {
          console.log('Floor deleted successfully (no rooms) in service:', floorToDelete.id); // New Log B
          this.floorsSignal.update(floors => floors.filter(floor => floor.id !== floorToDelete.id));
          if (this.selectedFloorSignal()?.id === floorToDelete.id) {
            this.selectedFloorSignal.set(null);
          }
        }),
        retry(1),
        catchError((error: HttpErrorResponse) => {
          console.error('Error deleting floor (no rooms) in service:', error); // New Log C
          return this.handleError(error);
        })
      );
    }
    // Collect all room deletion observables
    const roomDeletions = floorToDelete.rooms.map(room => {
      console.log('Preparing to delete room:', room.id, room.name); // Log 2
      return this.roomService.deleteRoom(room.id).pipe(
        catchError(error => {
          console.error(`Error deleting room ${room.id}:`, error);
          // Continue with other deletions even if one room fails
          return throwError(() => new Error(`Failed to delete room ${room.id}`));
        })
      )
    });
    
    console.log('Room deletions observables created:', roomDeletions.length); // Log 3

    // After all rooms are attempted to be deleted, then delete the floor
    return forkJoin(roomDeletions).pipe(
      concatMap(() => {
        console.log('All rooms processed, attempting to delete floor:', floorToDelete.id); // Log 4
        return this.http.delete<void>(`${this.apiUrl}/floors/${floorToDelete.id}`, {
          withCredentials: true
        }).pipe(
          tap(() => {
            console.log('Floor deleted successfully in service:', floorToDelete.id); // Log 5
            // Remove the deleted floor from the floorsSignal
            this.floorsSignal.update(floors => floors.filter(floor => floor.id !== floorToDelete.id));
            // If the deleted floor was the selected one, clear selectedFloorSignal
            if (this.selectedFloorSignal()?.id === floorToDelete.id) {
              this.selectedFloorSignal.set(null);
            }
          }),
          retry(1),
          catchError((error: HttpErrorResponse) => {
            console.error('Error deleting floor in service:', error); // Log 6
            return this.handleError(error);
          })
        );
      })
    );
  }

  /**
   * Toggles the occupancy status of a specific seat
   * @param roomId The ID of the room containing the seat
   * @param seatId The ID of the seat to toggle
   * Updates the selectedFloorSignal with the modified seat state
   */
  toggleSeatOccupancy(roomId: number, seatId: number) {
    this.selectedFloorSignal.update(floor => {
      if (!floor) return null;
      
      const updatedRooms = floor.rooms.map(room => {
        if (room.id === roomId) {
          const updatedSeats = room.seats.map(seat => {
            if (seat.id === seatId) {
              return { ...seat, occupied: !seat.occupied };
            }
            return seat;
          });
          return { ...room, seats: updatedSeats };
        }
        return room;
      });

      return { ...floor, rooms: updatedRooms };
    });
  }

  /**
   * Granular state update helpers for seats/rooms
   */
  updateSeatInRoom(roomId: number, seatId: number, seatPatch: Partial<Seat>): void {
    this.selectedFloorSignal.update(current => {
      if (!current) return null;
      const rooms = current.rooms.map(room => {
        if (room.id !== roomId) return room;
        const seats = room.seats.map(seat => seat.id === seatId ? { ...seat, ...seatPatch } : seat);
        return { ...room, seats };
      });
      return { ...current, rooms };
    });
  }

  deleteSeatFromRoom(roomId: number, seatId: number): void {
    this.selectedFloorSignal.update(current => {
      if (!current) return null;
      const rooms = current.rooms.map(room => {
        if (room.id !== roomId) return room;
        const seats = room.seats.filter(seat => seat.id !== seatId);
        return { ...room, seats };
      });
      return { ...current, rooms };
    });
  }

  updateRoomInSelectedFloor(roomId: number, roomPatch: Partial<Room>): void {
    this.selectedFloorSignal.update(current => {
      if (!current) return null;
      const rooms = current.rooms.map(room => 
        room.id === roomId ? { ...room, ...roomPatch } : room
      );
      return { ...current, rooms };
    });
  }

  addSeatToRoom(roomId: number, seat: Seat): void {
    this.selectedFloorSignal.update(current => {
      if (!current) return null;
      const rooms = current.rooms.map(room => {
        if (room.id !== roomId) return room;
        const seats = [...room.seats, seat].sort((a, b) => a.id - b.id);
        return { ...room, seats };
      });
      return { ...current, rooms };
    });
  }

  /**
   * Creates a new floor.
   * @param floorName The name of the new floor.
   * @returns An Observable that emits the newly created Floor object.
   */
  createFloor(floorName: string, floorNumber: number): Observable<Floor> {
    const newFloor = { name: floorName, floorNumber: floorNumber };
    return this.http.post<Floor>(`${this.apiUrl}/floors`, newFloor, {
      withCredentials: true,
      headers: { 'Accept': 'application/json' }
    }).pipe(
      tap((floor) => {
        this.floorsSignal.update(floors => [...floors, floor].sort((a, b) => a.floorNumber - b.floorNumber));
        // Optionally select the newly created floor
        this.selectedFloorSignal.set(floor);
      }),
      retry(1),
      catchError(this.handleError)
    );
  }

  /**
   * Updates an existing floor.
   * @param id The ID of the floor to update.
   * @param name The new name of the floor.
   * @param floorNumber The new floor number.
   * @returns An Observable that emits the updated Floor object.
   */
  updateFloor(id: number, name: string, floorNumber: number): Observable<Floor> {
    const payload = { id, name, floorNumber };
    return this.http.put<Floor>(`${this.apiUrl}/floors/${id}`, payload, {
      withCredentials: true,
      headers: { 'Accept': 'application/json' }
    }).pipe(
      tap(() => {
        // Update the list of floors
        this.floorsSignal.update(floors => 
          floors.map(f => f.id === id ? { ...f, name, floorNumber } : f)
                .sort((a, b) => a.floorNumber - b.floorNumber)
        );
        
        // Update selected floor if it matches
        const currentSelected = this.selectedFloorSignal();
        if (currentSelected && currentSelected.id === id) {
          this.selectedFloorSignal.update(current => 
            current ? { ...current, name, floorNumber } : null
          );
        }
      }),
      retry(1),
      catchError(this.handleError)
    );
  }

  getSeatInfo(seatId: number): Observable<Seat> {
    return this.http.get<Seat>(`${this.apiUrl}/seats/${seatId}`).pipe(
      retry(1),
      catchError((error: HttpErrorResponse) => {
        console.error('Error fetching seat info:', error);
        return throwError(() => error);
      })
    );
  }
}
