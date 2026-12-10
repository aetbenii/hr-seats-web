import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HeaderComponent } from './header.component';
import { AuthService } from '../../auth/auth.service';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AccountInfo } from '@azure/msal-browser';
import type { UserProfile } from '../../services/profile.service';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let loginStatusSubject: BehaviorSubject<boolean>;
  let userProfileSubject: BehaviorSubject<UserProfile | null>;

  const mockAccountInfo: AccountInfo = {
    homeAccountId: 'test-home-id',
    environment: 'test-env',
    tenantId: 'test-tenant',
    username: 'test@example.com',
    localAccountId: 'test-local-id',
    name: 'Test User',
    idTokenClaims: {
      given_name: 'Test',
      family_name: 'User',
      preferred_username: 'test@example.com',
      name: 'Test User'
    }
  };

  beforeEach(async () => {
    loginStatusSubject = new BehaviorSubject<boolean>(false);
    userProfileSubject = new BehaviorSubject<UserProfile | null>(null);

    authServiceSpy = jasmine.createSpyObj('AuthService', [
      'waitForInitialization',
      'getUserInfo',
      'isAdmin',
      'logout',
      'getCurrentUserProfile'
    ], {
      loginStatus$: loginStatusSubject.asObservable(),
      userProfile$: userProfileSubject.asObservable()
    });

    authServiceSpy.waitForInitialization.and.returnValue(Promise.resolve());
    authServiceSpy.getUserInfo.and.returnValue(null);
    authServiceSpy.isAdmin.and.returnValue(false);
    authServiceSpy.getCurrentUserProfile.and.returnValue(null);

    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        provideRouter([])
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize with default values', () => {
    expect(component.isAuthenticated).toBe(false);
    expect(component.userInfo).toBe(null);
    expect(component.displayName).toBe('');
    expect(component.isAdmin).toBe(false);
  });

  it('should have navigation links', () => {
    expect(component.navLinks.length).toBe(4);
    expect(component.navLinks[0]).toEqual({ path: '/dashboard', label: 'Dashboard' });
    expect(component.navLinks[1]).toEqual({ path: '/employees', label: 'Employees' });
    expect(component.navLinks[2]).toEqual({ path: '/floor-plans', label: 'Office assignments' });
    expect(component.navLinks[3]).toEqual({ path: '/floor-map', label: 'Floor Plan' });
  });

  it('should wait for auth initialization on ngOnInit', async () => {
    await component.ngOnInit();
    expect(authServiceSpy.waitForInitialization).toHaveBeenCalled();
  });

  it('should update authentication status when user logs in', async () => {
    authServiceSpy.getUserInfo.and.returnValue(mockAccountInfo);
    authServiceSpy.isAdmin.and.returnValue(true);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.isAuthenticated).toBe(true);
    expect(component.userInfo).toEqual(mockAccountInfo);
    expect(component.displayName).toBe('Test User');
    expect(component.isAdmin).toBe(true);
  });

  it('should clear user info when user logs out', async () => {
    // First log in
    authServiceSpy.getUserInfo.and.returnValue(mockAccountInfo);
    authServiceSpy.isAdmin.and.returnValue(true);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.isAuthenticated).toBe(true);
    expect(component.userInfo).toEqual(mockAccountInfo);

    // Then log out
    authServiceSpy.getUserInfo.and.returnValue(null);
    loginStatusSubject.next(false);

    expect(component.isAuthenticated).toBe(false);
    expect(component.userInfo).toBe(null);
    expect(component.displayName).toBe('');
    expect(component.isAdmin).toBe(false);
  });

  it('should update admin status when user profile changes', async () => {
    authServiceSpy.getUserInfo.and.returnValue(mockAccountInfo);
    authServiceSpy.isAdmin.and.returnValue(false);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.isAdmin).toBe(false);

    // Update admin status
    authServiceSpy.isAdmin.and.returnValue(true);
    const mockProfile: UserProfile = {
      firstName: 'Test',
      lastName: 'User',
      subject: 'test-subject',
      roles: ['admin'],
      isAdmin: true,
      workingEmail: 'test@example.com',
      userId: 'test-id',
      email: 'test@example.com',
      username: 'test@example.com'
    };
    userProfileSubject.next(mockProfile);

    expect(component.isAdmin).toBe(true);
  });

  it('should not update admin status when user profile changes but not authenticated', async () => {
    await component.ngOnInit();

    authServiceSpy.isAdmin.and.returnValue(true);
    const mockProfile: UserProfile = {
      firstName: 'Test',
      lastName: 'User',
      subject: 'test-subject',
      roles: ['admin'],
      isAdmin: true,
      workingEmail: 'test@example.com',
      userId: 'test-id',
      email: 'test@example.com',
      username: 'test@example.com'
    };
    userProfileSubject.next(mockProfile);

    expect(component.isAdmin).toBe(false);
  });

  it('should get display name from given_name and family_name', async () => {
    const accountInfo = {
      ...mockAccountInfo,
      idTokenClaims: {
        given_name: 'John',
        family_name: 'Doe'
      }
    };
    authServiceSpy.getUserInfo.and.returnValue(accountInfo);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.displayName).toBe('John Doe');
  });

  it('should get display name from name claim if given_name not available', async () => {
    const accountInfo = {
      ...mockAccountInfo,
      idTokenClaims: {
        name: 'Jane Smith'
      }
    };
    authServiceSpy.getUserInfo.and.returnValue(accountInfo);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.displayName).toBe('Jane Smith');
  });

  it('should get display name from preferred_username if name not available', async () => {
    const accountInfo = {
      ...mockAccountInfo,
      idTokenClaims: {
        preferred_username: 'user@example.com'
      }
    };
    authServiceSpy.getUserInfo.and.returnValue(accountInfo);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.displayName).toBe('user@example.com');
  });

  it('should use username as fallback for display name', async () => {
    const accountInfo = {
      ...mockAccountInfo,
      username: 'fallback@example.com',
      idTokenClaims: {}
    };
    authServiceSpy.getUserInfo.and.returnValue(accountInfo);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.displayName).toBe('fallback@example.com');
  });

  it('should return "User" if no display name available', async () => {
    const accountInfo = {
      ...mockAccountInfo,
      username: '',
      idTokenClaims: {}
    };
    authServiceSpy.getUserInfo.and.returnValue(accountInfo);

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(component.displayName).toBe('User');
  });

  it('should call authService.logout when logout is called', async () => {
    authServiceSpy.logout.and.returnValue(Promise.resolve());

    await component.logout();

    expect(authServiceSpy.logout).toHaveBeenCalled();
  });

  it('should handle logout errors gracefully', async () => {
    const consoleErrorSpy = spyOn(console, 'error');
    const error = new Error('Logout failed');
    authServiceSpy.logout.and.returnValue(Promise.reject(error));

    await component.logout();

    expect(consoleErrorSpy).toHaveBeenCalledWith('Logout error:', error);
  });

  it('should log authentication status changes', async () => {
    const consoleLogSpy = spyOn(console, 'log');

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(consoleLogSpy).toHaveBeenCalledWith('🔐 Header: Login status changed:', true);
  });

  it('should log admin status checks', async () => {
    const consoleLogSpy = spyOn(console, 'log');
    authServiceSpy.getUserInfo.and.returnValue(mockAccountInfo);
    authServiceSpy.isAdmin.and.returnValue(true);
    authServiceSpy.getCurrentUserProfile.and.returnValue({
      firstName: 'Test',
      lastName: 'User',
      subject: 'test-subject',
      roles: ['admin'],
      isAdmin: true,
      workingEmail: 'test@example.com',
      userId: 'test-id',
      email: 'test@example.com',
      username: 'test@example.com'
    });

    await component.ngOnInit();
    loginStatusSubject.next(true);

    expect(consoleLogSpy).toHaveBeenCalledWith('🔐 Header: Checking admin status:', jasmine.objectContaining({
      isAdmin: true
    }));
  });
});
