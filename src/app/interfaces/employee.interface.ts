import { Seat } from "./seat.interface";

export interface Employee {
  id: number;
  name: string;
  surname: string;
  occupation: string;
  email: string;
  accountName: string;
  telephone: string | null;
  trainee: boolean;
  external: boolean;
  createdAt: string;
  seats?: Seat[];
  seatIds?: number[];
} 