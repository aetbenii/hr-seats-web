import { Component, Inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

export interface EditRoomDialogData {
  roomName: string;
  roomNumber: string;
}

@Component({
  selector: 'app-edit-room-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    FormsModule,
    MatInputModule
  ],
  templateUrl: './edit-room-dialog.component.html',
  styles: [`
    .form-container {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      min-width: 300px;
      padding-top: 1rem;
    }
  `]
})
export class EditRoomDialogComponent {
  data: EditRoomDialogData;

  constructor(
    public dialogRef: MatDialogRef<EditRoomDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public originalData: { roomName: string, roomNumber: string }
  ) {
    this.data = { ...originalData };
  }

  onDelete(): void {
    this.dialogRef.close({ action: 'delete' });
  }

  onSave(): void {
    this.dialogRef.close({ action: 'save', data: this.data });
  }
}
