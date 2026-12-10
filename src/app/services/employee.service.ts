import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpErrorResponse } from '@angular/common/http';
import { Observable, throwError, forkJoin, of } from 'rxjs';
import { catchError, retry, map } from 'rxjs/operators';
import { Seat } from '../interfaces/seat.interface';
import { Employee } from '../interfaces/employee.interface';
import { environment } from '../../environments/environment';

export interface EmployeeResponse {
  content: Employee[];
  totalElements: number;
  totalPages: number;
  currentPage: number;
  size: number;
}

const API_BASE_URL = environment.apiBaseUrl;

@Injectable({
  providedIn: 'root'
})
export class EmployeeService {
  private readonly apiUrl = `${API_BASE_URL}/employees`;
  
  constructor(private readonly http: HttpClient) {}

  getEmployees(
    searchTerm = '',
    pageIndex = 0,
    pageSize = 5
  ): Observable<EmployeeResponse> {
    let params = new HttpParams()
      .set('page', pageIndex.toString())
      .set('size', pageSize.toString());

    if (searchTerm) {
      params = params.set('search', searchTerm);
    }

    // Use the search endpoint
    const url = `${this.apiUrl}/search`;
    
    return this.http.get<EmployeeResponse>(url, { params }).pipe(
      retry(1),
      catchError((error) => {
        console.warn('Error fetching employees:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Batch fetch employees by their IDs to avoid N+1 query problem
   * @param employeeIds Array of employee IDs to fetch
   * @returns Observable of employee array
   */
  getEmployeesByIds(employeeIds: number[]): Observable<Employee[]> {
    if (employeeIds.length === 0) {
      return new Observable(subscriber => {
        subscriber.next([]);
        subscriber.complete();
      });
    }

    // Create params for multiple IDs
    let params = new HttpParams();
    employeeIds.forEach(id => {
      params = params.append('ids', id.toString());
    });

    return this.http.get<Employee[]>(`${this.apiUrl}/batch`, { params }).pipe(
      retry(1),
      catchError((error) => {
        console.warn('Batch endpoint not available, falling back to individual requests:', error);
        // Fallback to individual requests if batch endpoint is not implemented
        return this.getEmployeesByIdsIndividually(employeeIds);
      })
    );
  }

  /**
   * Fallback method to fetch employees individually when batch endpoint is not available
   * @param employeeIds Array of employee IDs to fetch
   * @returns Observable of employee array
   */
  private getEmployeesByIdsIndividually(employeeIds: number[]): Observable<Employee[]> {
    if (employeeIds.length === 0) {
      return of([]);
    }

    // Create individual requests with error handling
    const requests = employeeIds.map(id => 
      this.getEmployeeById(id).pipe(
        catchError((error) => {
          console.warn(`Failed to fetch employee ${id}:`, error);
          // Return null for failed requests so we can filter them out
          return of(null);
        })
      )
    );

    // Use forkJoin to make all requests in parallel
    return forkJoin(requests).pipe(
      map(results => {
        // Filter out null results (failed requests)
        return results.filter((employee): employee is Employee => employee !== null);
      }),
      catchError((error) => {
        console.error('Error in individual employee requests:', error);
        return of([]);
      })
    );
  }

  getEmployeeById(id: number): Observable<Employee> {
    return this.http.get<Employee>(`${this.apiUrl}/${id}`).pipe(
      retry(1),
      catchError((error) => {
        console.error('Error fetching employee:', error);
        return throwError(() => error);
      })
    );
  }

  createEmployee(employee: Omit<Employee, 'id' | 'createdAt'>): Observable<Employee> {
    return this.http.post<Employee>(this.apiUrl, employee).pipe(
      catchError((error) => {
        console.error('Error creating employee:', error);
        return throwError(() => error);
      })
    );
  }

  updateEmployee(id: number, employee: Omit<Employee, 'id' | 'createdAt'>): Observable<Employee> {
    return this.http.put<Employee>(`${this.apiUrl}/${id}`, employee).pipe(
      catchError((error) => {
        console.error('Error updating employee:', error);
        return throwError(() => error);
      })
    );
  }

  deleteEmployee(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`).pipe(
      catchError((error) => {
        console.error('Error deleting employee:', error);
        return throwError(() => error);
      })
    );
  }

  getEmployeeSeats(employeeId: number): Observable<Seat[]> {
    return this.http.get<Seat[]>(`${this.apiUrl}/${employeeId}/seats`).pipe(
      retry(1),
      catchError((error) => {
        console.error('Error fetching employee seats:', error);
        return throwError(() => error);
      })
    );
  }

  assignSeat(employeeId: number, seatId: number): Observable<void> {
    return this.http.put<void>(`${this.apiUrl}/${employeeId}/seats/${seatId}`, {}).pipe(
      catchError((error) => {
        console.error('Error assigning seat:', error);
        return throwError(() => error);
      })
    );
  }

  private handleError(error: HttpErrorResponse) {
    let errorMessage = 'An error occurred';
    
    if (error.error instanceof ErrorEvent) {
      errorMessage = `Error: ${error.error.message}`;
    } else {
      errorMessage = `Error Code: ${error.status}\nMessage: ${error.message}`;
    }
    
    console.error(errorMessage);
    return throwError(() => new Error(errorMessage));
  }
}
