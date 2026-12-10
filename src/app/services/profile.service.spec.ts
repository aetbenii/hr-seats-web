import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ProfileService, UserProfile } from './profile.service';
import { environment } from '../../environments/environment';

describe('ProfileService', () => {
  let service: ProfileService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ProfileService],
    });

    service = TestBed.inject(ProfileService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should fetch user profile', (done) => {
    const mock: UserProfile = {
      firstName: 'Ada', lastName: 'Lovelace', subject: 'sub', roles: ['user'], isAdmin: false,
      workingEmail: 'ada@example.com', userId: 'uid', email: 'ada@example.com', username: 'ada'
    };

    service.getUserProfile().subscribe((res) => {
      expect(res.username).toBe('ada');
      done();
    });

    const req = httpMock.expectOne(`${environment.msal.apiEndpoint}/auth/profile`);
    expect(req.request.method).toBe('GET');
    req.flush(mock);
  });

  it('should fetch user profile with admin role', (done) => {
    const mock: UserProfile = {
      firstName: 'Grace', lastName: 'Hopper', subject: 'sub', roles: ['admin', 'user'], isAdmin: true,
      workingEmail: 'grace@example.com', userId: 'uid2', email: 'grace@example.com', username: 'grace'
    };

    service.getUserProfile().subscribe((res) => {
      expect(res.isAdmin).toBe(true);
      expect(res.roles).toContain('admin');
      expect(res.firstName).toBe('Grace');
      expect(res.lastName).toBe('Hopper');
      done();
    });

    const req = httpMock.expectOne(`${environment.msal.apiEndpoint}/auth/profile`);
    expect(req.request.method).toBe('GET');
    req.flush(mock);
  });

  it('should handle error when fetching user profile fails', (done) => {
    service.getUserProfile().subscribe({
      next: () => done.fail('expected error'),
      error: (err) => {
        expect(err.status).toBe(404);
        done();
      }
    });

    const req = httpMock.expectOne(`${environment.msal.apiEndpoint}/auth/profile`);
    req.flush({ message: 'User not found' }, { status: 404, statusText: 'Not Found' });
  });

  it('should handle unauthorized error', (done) => {
    service.getUserProfile().subscribe({
      next: () => done.fail('expected error'),
      error: (err) => {
        expect(err.status).toBe(401);
        done();
      }
    });

    const req = httpMock.expectOne(`${environment.msal.apiEndpoint}/auth/profile`);
    req.flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
  });

  it('should return profile with all required fields', (done) => {
    const mock: UserProfile = {
      firstName: 'Alan',
      lastName: 'Turing',
      subject: 'test-subject',
      roles: ['developer', 'user'],
      isAdmin: false,
      workingEmail: 'alan.turing@example.com',
      userId: 'user-123',
      email: 'alan@example.com',
      username: 'aturning'
    };

    service.getUserProfile().subscribe((res) => {
      expect(res.firstName).toBe('Alan');
      expect(res.lastName).toBe('Turing');
      expect(res.subject).toBe('test-subject');
      expect(res.roles.length).toBe(2);
      expect(res.isAdmin).toBe(false);
      expect(res.workingEmail).toBe('alan.turing@example.com');
      expect(res.userId).toBe('user-123');
      expect(res.email).toBe('alan@example.com');
      expect(res.username).toBe('aturning');
      done();
    });

    const req = httpMock.expectOne(`${environment.msal.apiEndpoint}/auth/profile`);
    req.flush(mock);
  });
});
