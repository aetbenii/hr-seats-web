import { Component, OnInit, inject, DestroyRef, Signal } from '@angular/core';
import { forkJoin, of, concatMap, catchError } from 'rxjs';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { FloorService } from '../../services/floor.service';
import { AuthService } from '../../auth/auth.service';
import { MatButtonModule } from '@angular/material/button';
import { jsPDF } from 'jspdf';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { UnassignSeatDialogComponent } from '../unassign-seat-dialog/unassign-seat-dialog.component';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Floor } from '../../interfaces/floor.interface';
import { Room } from '../../interfaces/room.interface';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { DeleteSeatDialogComponent } from './delete-seat-dialog/delete-seat-dialog.component';
import { AddSeatDialogComponent } from './add-seat-dialog/add-seat-dialog.component';
import { ConfirmationDialogComponent } from '../shared/confirmation-dialog/confirmation-dialog.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
// environment reference removed (unused)
import { SeatService } from '../../services/seat.service';
import { RoomService } from '../../services/room.service';
import { EditRoomDialogComponent } from './edit-room-dialog/edit-room-dialog.component';
import { HttpErrorResponse } from '@angular/common/http';
import { AddRoomDialogComponent } from './add-room-dialog/add-room-dialog.component';
import { Employee } from '../../interfaces/employee.interface';


@Component({
  selector: 'app-floor-plans',
  standalone: true,
  imports: [
    CommonModule,
    MatCardModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatProgressSpinnerModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatDialogModule,
    MatSnackBarModule,
    MatTooltipModule,
    RouterModule
  ],
  templateUrl: './floor-plans.component.html',
  styleUrls: ['./floor-plans.component.scss']
})
export class FloorPlansComponent implements OnInit {
  loading = false;
  error: string | null = null;
  selectedFloorControl = new FormControl<number | null>(null);
  floors: Signal<Floor[]>;
  selectedFloor: Signal<Floor | null>;
  private destroyRef = inject(DestroyRef);

  constructor(
    private floorService: FloorService,
    private authService: AuthService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private seatService: SeatService,
    private roomService: RoomService,
    private route: ActivatedRoute
  ) {
    this.floors = floorService.floors;
    this.selectedFloor = floorService.selectedFloor;

  }

  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  isRoomEmpty(room: Room): boolean {
    return !room.seats.some(seat => seat.occupied);
  }

  onEmployeeClick(event: Event, employeeId: number, employeeName: string, seatId: number): void {
    if (!this.isAdmin()) {
      return; // Only admin can unassign seats
    }
    
    event.stopPropagation();
    const dialogRef = this.dialog.open(UnassignSeatDialogComponent, {
      width: '400px',
      data: { employeeId, employeeName }
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result) {
          this.unassignSeat(employeeId, seatId);
          console.log(this.selectedFloor()?.rooms)
        }
      });
  }

  onDeleteClick(event: Event, seatId: number, seatNumber: string){
    if (!this.isAdmin()) {
      return; // Only admin can delete seats
    }
    
    event.stopPropagation();
    const dialogRef = this.dialog.open(DeleteSeatDialogComponent, {
      width: '400px',
      data: {
        seatId,
        seatNumber
      }
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if(result){
          this.deleteSeat(seatId);
        }
      });
  }

  onAddClick(roomId: number){
    if (!this.isAdmin()) {
      return; // Only admin can add seats
    }
    
    const dialogRef = this.dialog.open(AddSeatDialogComponent, {
      width: '400px',
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if(result){
          this.createSeat(result, roomId)
          console.log(result, roomId);
        }
      })
  }

  private createSeat(seatNumber: string, roomId: number): void {
    this.seatService.createSeat(roomId, seatNumber)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.snackBar.open('Seat created successfully', 'Close', { duration: 3000 });
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error creating seat:', error);
          this.snackBar.open('Failed to create seat', 'Close', {
            duration: 5000,
            horizontalPosition: 'end',
            verticalPosition: 'top',
            panelClass: ['error-snackbar']
          });
        }
      });
  }


  private deleteSeat(seatId:number):void{
    const floor = this.selectedFloor();
    if (!floor) return;
    const room = floor.rooms.find(r => r.seats.some(s => s.id === seatId));
    if (!room) return;
    this.seatService.deleteSeat(room.id, seatId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.snackBar.open('Seat deleted successfully', 'Close', { duration: 3000 });
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error deleting seat:', error);
          this.snackBar.open('Failed to delete seat', 'Close', {
            duration: 5000,
            horizontalPosition: 'end',
            verticalPosition: 'top',
            panelClass: ['error-snackbar']
          });
        }
      });
  }

  private unassignSeat(employeeId: number, seatId: number): void {
    this.seatService.unassignSeat(employeeId, seatId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.snackBar.open('Seat unassigned successfully', 'Close', { duration: 3000 });
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error unassigning seat:', error);
          this.snackBar.open('Failed to unassign seat', 'Close', {
            duration: 5000,
            horizontalPosition: 'end',
            verticalPosition: 'top',
            panelClass: ['error-snackbar']
          });
        }
      });
  }







  onCreateRoomClick(): void {
    if (!this.isAdmin()) {
      return;
    }

    const dialogRef = this.dialog.open(AddRoomDialogComponent, {
      width: '400px',
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result && result.roomName && result.roomNumber) {
          const floor = this.selectedFloor();
          if (!floor) return;

          this.roomService.createRoom(floor.id, result.roomName, result.roomNumber)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
              next: () => {
                this.snackBar.open('Room created successfully', 'Close', { duration: 3000 });
                if (this.selectedFloorControl.value) {
                  this.floorService.loadFloor(this.selectedFloorControl.value);
                }
              },
              error: (error: HttpErrorResponse) => {
                console.error('Error creating room:', error);
                this.snackBar.open('Failed to create room', 'Close', {
                  duration: 5000,
                  horizontalPosition: 'end',
                  verticalPosition: 'top',
                  panelClass: ['error-snackbar']
                });
              }
            });
        }
      });
  }

  onEditRoomDetailsClick(room: Room): void {
    const dialogRef = this.dialog.open(EditRoomDialogComponent, {
      width: '400px',
      data: { roomName: room.name, roomNumber: room.roomNumber }
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result?.action === 'save') {
          this.updateRoomDetails(room, result.data.roomName, result.data.roomNumber);
        } else if (result?.action === 'delete') {
          this.confirmDeleteRoom(room);
        }
      });
  }



  private confirmDeleteRoom(room: Room): void {
    const dialogRef = this.dialog.open(ConfirmationDialogComponent, {
      width: '400px',
      data: {
        title: 'Delete Room',
        message: `Are you sure you want to delete room ${room.name} (${room.roomNumber})? This will also remove all seats in this room.`,
        confirmText: 'Delete',
        cancelText: 'Cancel'
      }
    });

    dialogRef.afterClosed()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(result => {
        if (result) {
          // 1. Prepare observables to delete all seats in this room
          const deleteSeatsObservables = (room.seats || []).map(seat => 
            this.seatService.deleteSeat(room.id, seat.id).pipe(
              catchError(err => {
                console.error(`Failed to delete seat ${seat.id} in room ${room.id}`, err);
                return of(null); // Continue even if single seat deletion fails
              })
            )
          );

          // 2. Execute seat deletions first, then delete the room
          (deleteSeatsObservables.length > 0 ? forkJoin(deleteSeatsObservables) : of([]))
            .pipe(
              concatMap(() => this.roomService.deleteRoom(room.id)),
              takeUntilDestroyed(this.destroyRef)
            )
            .subscribe({
              next: () => {
                this.snackBar.open('Room and seats deleted successfully', 'Close', { duration: 3000 });
                if (this.selectedFloorControl.value) {
                  this.floorService.loadFloor(this.selectedFloorControl.value);
                }
              },
              error: (error: HttpErrorResponse) => {
                console.error('Error deleting room or seats:', error);
                this.snackBar.open('Failed to delete room completely', 'Close', {
                  duration: 5000,
                  horizontalPosition: 'end',
                  verticalPosition: 'top',
                  panelClass: ['error-snackbar']
                });
              }
            });
        }
      });
  }

  private updateRoomDetails(room: Room, name: string, roomNumber: string): void {
    const floor = this.selectedFloor();
    if (!floor) {
      console.error('No floor selected');
      return;
    }
    
    // Only send the fields that the backend expects for a room update
    const roomUpdate: Partial<Room> = {
      name,
      roomNumber,
      x: room.x,
      y: room.y,
      width: room.width,
      height: room.height
    };

    this.roomService.updateRoomDetails(room.id, floor.id, roomUpdate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.snackBar.open('Room details updated successfully', 'Close', { duration: 3000 });
          // Live update the local state so the UI reflects the change immediately
          this.floorService.updateRoomInSelectedFloor(room.id, { name, roomNumber });
        },
        error: (error: HttpErrorResponse) => {
          console.error('Error updating room details:', error);
          this.snackBar.open('Failed to update room details', 'Close', {
            duration: 5000,
            horizontalPosition: 'end',
            verticalPosition: 'top',
            panelClass: ['error-snackbar']
          });
        }
      });
  }

  async ngOnInit(): Promise<void> {
    this.route.queryParams.subscribe(params => {
      if(params['floorId']){
        this.selectedFloorControl.setValue(params['floorId']);
      }
    });
    // Handle floor selection changes
    this.selectedFloorControl.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(async floorNumber => {
      if (floorNumber !== null) {
        this.loading = true;
        this.error = null;
        try {
          // Force load the floor to ensure we have the latest coordinates from the backend
          await this.floorService.loadFloor(floorNumber, true);
          const floor = this.selectedFloor();
          if (floor) {
            this.sortRoomSeats(floor.rooms);
          } 
        } catch (error) {
          console.error('Error loading floor:', error);
          this.error = 'Failed to load floor';
        } finally {
          this.loading = false;
        }
      }
    });

    // Set initial floor selection
    const currentFloors = this.floors();
    if (currentFloors.length > 0 && this.selectedFloorControl.value === null) {
      const defaultFloor = currentFloors.find(f => f.floorNumber === 9);
      if (defaultFloor) {
        this.selectedFloorControl.setValue(9);
      } else {
        this.selectedFloorControl.setValue(currentFloors[0].floorNumber);
      }
    }
  }



  printRoomLabel(room: Room): void {
    // Create a new PDF document
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    let yPosition = 20;

    // Add room header
    doc.setFontSize(20);
    doc.text(`${room.name} (Room ${room.roomNumber})`, pageWidth / 2, yPosition, { align: 'center' });

    // Add floor name
    yPosition += 10;
    doc.setFontSize(14);
    const floor = this.selectedFloor();
    if (floor) {
      doc.text(floor.name, pageWidth / 2, yPosition, { align: 'center' });
    }

    // Add employees list
    yPosition += 20;
    doc.setFontSize(12);

    room.seats.forEach(seat => {
      if (seat.employees) {
        seat.employees.forEach(employee => {
          const text = `${seat.seatNumber}: ${employee.name} ${employee.surname} - ${employee.occupation}`;
          doc.text(text, 20, yPosition);
          yPosition += 10;
        })
      }
    });

    // Save the PDF
    doc.save(`room-${room.roomNumber}-label.pdf`);
  }



  getEmployeeClass(employee: Employee): string {
    if (employee.trainee) {
      return 'trainee-employee';
    } else if (employee.external) {
      return 'external-employee';
    }
    return '';
  }

  sortRoomSeats(rooms: Room[]): void{
    rooms.forEach(room => {
      if (room.seats){
        room.seats.sort((a,b) => 
          a.seatNumber.localeCompare(b.seatNumber, undefined, {numeric: true, sensitivity: 'base'})
        );
      }
    });
  }
}