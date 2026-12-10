import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DashboardService } from './dashboard.service';
import { environment } from '../../environments/environment';
import { DashboardStats } from '../interfaces/dashboard.interface';

describe('DashboardService', () => {
  let service: DashboardService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [DashboardService],
    });

    service = TestBed.inject(DashboardService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should fetch dashboard stats from API', (done) => {
    const mockResponse = { totalEmployees: 1, totalFloors: 1, totalOffices: 1, totalSeats: 1, occupancyRate: 50, officesPerFloor: [], seatsPerFloor: [] };

    service.getDashboardStats().subscribe((res) => {
      expect(res.totalEmployees).toBe(1);
      done();
    });

    const url = `${environment.apiBaseUrl}/stats`;
    const req = httpMock.expectOne(url);
    expect(req.request.method).toBe('GET');
    req.flush(mockResponse);
  });

  it('should fall back to mock data in development on error', (done) => {
    expect(environment.production).toBeFalse();

    service.getDashboardStats().subscribe((res) => {
      expect(res.totalEmployees).toBeGreaterThan(0);
      done();
    });

    const url = `${environment.apiBaseUrl}/stats`;
    // Due to retry(1), flush two errors so catchError executes
    const req1 = httpMock.expectOne(url);
    req1.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });

    const req2 = httpMock.expectOne(url);
    req2.flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
  });

  it('should cache the result and not refetch on subsequent subscriptions', (done) => {
    const mockResponse = { totalEmployees: 3, totalFloors: 2, totalOffices: 2, totalSeats: 10, occupancyRate: 30, officesPerFloor: [], seatsPerFloor: [] };

    const values: number[] = [];

    // Subscribe twice before flush to simulate multiple consumers
    service.getDashboardStats().subscribe((res) => values.push(res.totalEmployees));
    service.getDashboardStats().subscribe((res) => values.push(res.totalEmployees));

    const url = `${environment.apiBaseUrl}/stats`;
    const req = httpMock.expectOne(url);
    req.flush(mockResponse);

    // No further HTTP requests should be made
    expect(values).toEqual([3, 3]);
    done();
  });

  it('should log error when API call fails', (done) => {
    const consoleErrorSpy = spyOn(console, 'error');
    const consoleWarnSpy = spyOn(console, 'warn');

    service.getDashboardStats().subscribe(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error fetching dashboard stats:', jasmine.anything());
      expect(consoleWarnSpy).toHaveBeenCalledWith('Using mock data in development mode');
      done();
    });

    const url = `${environment.apiBaseUrl}/stats`;
    const req1 = httpMock.expectOne(url);
    req1.flush({ message: 'error' }, { status: 500, statusText: 'Server Error' });

    const req2 = httpMock.expectOne(url);
    req2.flush({ message: 'error' }, { status: 500, statusText: 'Server Error' });
  });

  it('should return mock data with expected structure', (done) => {
    service.getDashboardStats().subscribe((stats) => {
      expect(stats.totalEmployees).toBeDefined();
      expect(stats.totalFloors).toBeDefined();
      expect(stats.totalOffices).toBeDefined();
      expect(stats.totalSeats).toBeDefined();
      expect(stats.occupancyRate).toBeDefined();
      expect(Array.isArray(stats.officesPerFloor)).toBe(true);
      expect(Array.isArray(stats.seatsPerFloor)).toBe(true);
      done();
    });

    const url = `${environment.apiBaseUrl}/stats`;
    const req1 = httpMock.expectOne(url);
    req1.flush({ message: 'error' }, { status: 500, statusText: 'Server Error' });

    const req2 = httpMock.expectOne(url);
    req2.flush({ message: 'error' }, { status: 500, statusText: 'Server Error' });
  });

  it('should use shareReplay for caching across multiple subscribers', (done) => {
    const mockResponse = { totalEmployees: 10, totalFloors: 3, totalOffices: 5, totalSeats: 25, occupancyRate: 80, officesPerFloor: [], seatsPerFloor: [] };

    let firstValue: DashboardStats;
    let secondValue: DashboardStats;

    // First subscription
    service.getDashboardStats().subscribe((res) => {
      firstValue = res;
    });

    const url = `${environment.apiBaseUrl}/stats`;
    const req = httpMock.expectOne(url);
    req.flush(mockResponse);

    // Second subscription (should use cached value)
    service.getDashboardStats().subscribe((res) => {
      secondValue = res;
      expect(firstValue).toEqual(secondValue);
      expect(firstValue.totalEmployees).toBe(10);
      done();
    });
  });

  it('should handle successful API response with all fields', (done) => {
    const mockResponse = {
      totalEmployees: 150,
      totalFloors: 4,
      totalOffices: 40,
      totalSeats: 200,
      occupancyRate: 75,
      officesPerFloor: [
        { floorNumber: 1, officeCount: 12 },
        { floorNumber: 2, officeCount: 10 }
      ],
      seatsPerFloor: [
        { floorNumber: 1, seatCount: 60 },
        { floorNumber: 2, seatCount: 50 }
      ]
    };

    service.getDashboardStats().subscribe((res) => {
      expect(res.totalEmployees).toBe(150);
      expect(res.totalFloors).toBe(4);
      expect(res.officesPerFloor.length).toBe(2);
      expect(res.seatsPerFloor.length).toBe(2);
      expect(res.occupancyRate).toBe(75);
      done();
    });

    const req = httpMock.expectOne(`${environment.apiBaseUrl}/stats`);
    req.flush(mockResponse);
  });
});
