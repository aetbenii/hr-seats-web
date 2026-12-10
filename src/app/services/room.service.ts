import { Injectable, signal } from "@angular/core";
import { Room } from "../interfaces/room.interface";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { catchError, Observable, retry, tap, throwError } from "rxjs";
import { Seat } from "../interfaces/seat.interface";
import { environment } from '../../environments/environment';

@Injectable({
    providedIn: 'root'
})
export class RoomService {

    private readonly apiUrl = environment.apiBaseUrl;

    private readonly selectedRoomSignal = signal<Room | null>(null);

    private readonly roomSignal = signal<Room[]>([]);

    constructor(private readonly http: HttpClient) {
        
    }

    get selectedRoom(){
        return this.selectedRoomSignal.asReadonly();
    }

    get rooms() {
        return this.roomSignal.asReadonly();
    }

    private handleError(error: HttpErrorResponse){
        console.error('An error occurred:', error);
        if(error.status === 0) {
            console.error('Client-side error: ', error.error);
        } else {
            console.error(`Backend returned code ${error.status}, body was:`, error.error);
        }
        return throwError(() => new Error('Something went wrong; please try again later'));
    }

    private loadRooms() {
        this.http.get<Room[]>(`${this.apiUrl}/rooms`, {
            headers: {
                'Accept': 'application/json'
            },
            withCredentials: true
        })
        .pipe(
            retry(1),
            catchError(this.handleError)
        )
        .subscribe({
            next:(rooms) => {
                console.log('Received rooms data:', rooms);
                this.roomSignal.set(rooms);
            },
            error: (error) => {
                console.error('Error loading rooms', error);
                this.roomSignal.set([]);
            }
        });
    }

    loadRoom(roomId: number): Observable<Room> {
        return this.http.get<Room>(`${this.apiUrl}/rooms/${roomId}`, {
            headers: {
                'Accept': 'application/json'
            },
            withCredentials: true
        })
        .pipe(
            retry(1),
            tap(room => {
                this.selectedRoomSignal.set(room);
            }),
            catchError(this.handleError)
        )
    }

    createRoom(floorId: number, name: string, roomNumber: string): Observable<Room> {
        const room = {
            name,
            roomNumber,
            floor: { id: floorId },
            x: 0,
            y: 0,
            width: 100,
            height: 100
        };
        return this.http.post<Room>(`${this.apiUrl}/rooms`, room, {
            headers: { 'Content-Type': 'application/json' },
            withCredentials: true
        }).pipe(
            catchError(error => {
                console.error('Error creating room:', error);
                return throwError(() => new Error('Create failed'));
            })
        );
    }

    updateRoom(id: number, updates: Partial<Room>): Observable<Room> {
    return this.http.patch<Room>(`${this.apiUrl}/rooms/${id}/geometry`, updates, {
        headers: { 'Content-Type': 'application/json' }
    }).pipe(
        catchError(error => {
        console.error('Error updating room:', error);
        return throwError(() => new Error('Update fehlgeschlagen'));
        })
    );
    }

    updateRoomDetails(id: number, floorId: number, updates: Partial<Room>): Observable<Room> {
        return this.http.put<Room>(`${this.apiUrl}/rooms/${id}`, { ...updates, id, floor: { id: floorId } }, {
            headers: { 'Content-Type': 'application/json' }
        }).pipe(
            catchError(error => {
                console.error('Error updating room details:', error);
                return throwError(() => new Error('Update failed'));
            })
        );
    }

    deleteRoom(id: number): Observable<void> {
        return this.http.delete<void>(`${this.apiUrl}/rooms/${id}`).pipe(
            catchError(error => {
                console.error('Error deleting room:', error);
                return throwError(() => new Error('Delete failed'));
            })
        );
    }

    updateSeat(roomId: number, seatId: number, updates: Partial<Seat>): Observable<Seat> {
        return this.http.patch<Seat>(`${this.apiUrl}/rooms/${roomId}/seats/${seatId}/geometry`, updates, {
            headers: { 'Content-Type': 'application/json' }
        }).pipe(
            catchError(error => {
                console.error('Error updating seat:', error);
                return throwError(() => new Error('Update failed'));
            })
        );
    }


    getSeatInfo(seatId: number): Observable<Seat> {
        return this.http.get<Seat>(`${this.apiUrl}/seats/${seatId}`).pipe(
          retry(1),
          catchError((error) => {
            console.error('Error fetching seat info:', error);
            return throwError(() => error);
          })
        );
      }

    getSeatsByRoomId(roomId: number): Observable<Seat[]> {
        return this.http.get<Seat[]>(`${this.apiUrl}/rooms/${roomId}/seats`).pipe(
            retry(1),
            catchError((error) => {
                console.error('Error fetching seats:', error);
                return throwError(() => error);
            })
        );
    }
}

