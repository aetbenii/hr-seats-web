import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from './auth.service';
import { ProfileService } from '../services/profile.service';
import { MsalService } from '@azure/msal-angular';
import { BehaviorSubject } from 'rxjs';
import type { UserProfile } from '../services/profile.service';

class MockMsalInstance {
  initialize = jasmine.createSpy('initialize').and.returnValue(Promise.resolve());
  handleRedirectPromise = jasmine.createSpy('handleRedirectPromise').and.returnValue(Promise.resolve(null));
  getAllAccounts = jasmine.createSpy('getAllAccounts').and.returnValue([]);
  setActiveAccount = jasmine.createSpy('setActiveAccount');
  acquireTokenSilent = jasmine.createSpy('acquireTokenSilent').and.returnValue(Promise.resolve({ accessToken: 'token', scopes: [], expiresOn: new Date() }));
  acquireTokenRedirect = jasmine.createSpy('acquireTokenRedirect').and.returnValue(Promise.resolve());
  getConfiguration = jasmine.createSpy('getConfiguration').and.returnValue({ auth: { clientId: 'client-id', authority: 'https://example.com', knownAuthorities: [], redirectUri: 'http://localhost' } });
}

class MockMsalService {
  instance = new MockMsalInstance();
  loginRedirect = jasmine.createSpy('loginRedirect').and.returnValue(Promise.resolve());
  logoutRedirect = jasmine.createSpy('logoutRedirect').and.returnValue(Promise.resolve());
}

class MockProfileService {
  getUserProfile = jasmine.createSpy('getUserProfile').and.returnValue(of({
    firstName: 'Ada',
    lastName: 'Lovelace',
    subject: 'sub',
    roles: ['user'],
    isAdmin: false,
    workingEmail: 'ada@example.com',
    userId: 'uid',
    email: 'ada@example.com',
    username: 'ada'
  }));
}

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        AuthService,
        { provide: MsalService, useClass: MockMsalService },
        { provide: ProfileService, useClass: MockProfileService },
      ],
    });

    service = TestBed.inject(AuthService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should report not logged in when no accounts', fakeAsync(() => {
    service.waitForInitialization();
    flushMicrotasks();
    expect(service.isLoggedIn()).toBeFalse();
  }));

  it('should decode a valid JWT payload', () => {
    const payload = { sub: '123', name: 'Test' };
    const base64url = (obj: unknown) => {
      const json = JSON.stringify(obj);
      return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    };
    const token = `aaa.${base64url(payload)}.bbb`;
    const decoded = service.decodeJWT(token);
    expect(decoded).toBeTruthy();
    expect((decoded as Record<string, unknown>)['sub']).toBe('123');
  });

  it('should return null for invalid JWT', () => {
    const decoded = service.decodeJWT('invalid.token');
    expect(decoded).toBeNull();
  });

  it('isAdmin should reflect profile state', () => {
    expect(service.isAdmin()).toBeFalse();
    (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next({
      firstName: 'A', lastName: 'B', subject: 's', roles: ['admin'], isAdmin: true,
      workingEmail: '', userId: 'u', email: '', username: ''
    });
    expect(service.isAdmin()).toBeTrue();
  });

  // Login/Logout Flow Tests
  describe('Login/Logout Flows', () => {
    it('should call loginRedirect when login is invoked', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;

      await service.waitForInitialization();
      await service.login();

      expect(msalService.loginRedirect).toHaveBeenCalled();
    });
    it('should handle login errors gracefully', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.loginRedirect.and.returnValue(Promise.reject(new Error('Login failed')));
      spyOn(console, 'error');

      await service.waitForInitialization();

      try {
        await service.login();
        fail('Should have thrown an error');
      } catch {
        expect(console.error).toHaveBeenCalledWith('❌ Login redirect failed', jasmine.any(Error));
      }
    });

    it('should call logoutRedirect when logout is invoked', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;

      await service.waitForInitialization();
      await service.logout();

      expect(msalService.logoutRedirect).toHaveBeenCalledWith({
        postLogoutRedirectUri: window.location.origin
      });
    });

    it('should clear user profile on logout', async () => {
      (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next({
        firstName: 'A', lastName: 'B', subject: 's', roles: ['user'], isAdmin: false,
        workingEmail: 'a@example.com', userId: 'u', email: 'a@example.com', username: 'a'
      });

      await service.waitForInitialization();
      await service.logout();

      expect(service.getUserProfile()).toBeNull();
    });

    it('should handle logout errors', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.logoutRedirect.and.returnValue(Promise.reject(new Error('Logout failed')));
      spyOn(console, 'error');

      await service.waitForInitialization();

      try {
        await service.logout();
        fail('Should have thrown an error');
      } catch {
        expect(console.error).toHaveBeenCalledWith('❌ Logout failed', jasmine.any(Error));
      }
    });
  });

  // Token Acquisition Tests
  describe('Token Acquisition', () => {
    it('should return access token when user is logged in', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idTokenClaims: {}
      }]);

      await service.waitForInitialization();
      const token = await service.getAccessToken();
      expect(token).toBe('token');
    });

    it('should return null when no accounts are found', async () => {
      await service.waitForInitialization();
      const token = await service.getAccessToken();
      expect(token).toBeNull();
    });

    it('should handle token acquisition errors', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      const consoleSpy = spyOn(console, 'error');

      await service.waitForInitialization();

      // Now set up the error condition after initialization
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idTokenClaims: {}
      }]);
      msalService.instance.acquireTokenSilent.and.returnValue(Promise.reject(new Error('Token error')));
      msalService.instance.acquireTokenRedirect.and.returnValue(Promise.resolve());

      const result = await service.getAccessToken();

      expect(consoleSpy).toHaveBeenCalled();
      expect(consoleSpy).toHaveBeenCalledWith('❌ Failed to acquire access token silently:', jasmine.any(Error));
      expect(result).toBeNull();
    });

    it('should get ID token when user is logged in', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idToken: 'id-token-123',
        idTokenClaims: {}
      }]);

      await service.waitForInitialization();
      const idToken = service.getIdToken();
      expect(idToken).toBe('id-token-123');
    });

    it('should return null when getting ID token without accounts', async () => {
      await service.waitForInitialization();
      const idToken = service.getIdToken();
      expect(idToken).toBeNull();
    });
  });

  // User Info Tests
  describe('User Info', () => {
    it('should get user info when logged in', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      const mockAccount = {
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idTokenClaims: {}
      };
      msalService.instance.getAllAccounts.and.returnValue([mockAccount]);

      await service.waitForInitialization();
      const userInfo = service.getUserInfo();
      expect(userInfo).toEqual(mockAccount);
    });

    it('should return null when no user is logged in', async () => {
      await service.waitForInitialization();
      const userInfo = service.getUserInfo();
      expect(userInfo).toBeNull();
    });
  });

  // Profile and Role Tests
  describe('Profile and Role Management', () => {
    xit('should fetch user profile on initialization', async () => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      const profileService = TestBed.inject(ProfileService) as unknown as MockProfileService;

      // Reset the spy to clear any previous calls
      profileService.getUserProfile.calls.reset();

      // Set up the mock before creating a new service instance
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idTokenClaims: {}
      }]);

      msalService.instance.handleRedirectPromise.and.returnValue(Promise.resolve({
        accessToken: 'token',
        account: {
          homeAccountId: 'home-id',
          environment: 'env',
          tenantId: 'tenant-id',
          username: 'user@example.com',
          localAccountId: 'local-id',
          name: 'Test User',
          idTokenClaims: {}
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any));

      // Create a new service instance that will use the configured mock
      const newService = new AuthService(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        msalService as any,
        TestBed.inject(Router),
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        profileService as any
      );

      await newService.waitForInitialization();

      // Wait a bit for the profile fetch which has a 100ms delay
      await new Promise(resolve => setTimeout(resolve, 200));

      expect(profileService.getUserProfile).toHaveBeenCalled();
    });

    it('should check if user has specific role', () => {
      (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next({
        firstName: 'A', lastName: 'B', subject: 's', roles: ['admin', 'user'], isAdmin: true,
        workingEmail: '', userId: 'u', email: '', username: ''
      });

      expect(service.hasRole('admin')).toBeTrue();
      expect(service.hasRole('user')).toBeTrue();
      expect(service.hasRole('editor')).toBeFalse();
    });

    it('should return false for role check when no profile', () => {
      (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next(null);

      expect(service.hasRole('admin')).toBeFalse();
    });

    it('should get user roles from profile', () => {
      (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next({
        firstName: 'A', lastName: 'B', subject: 's', roles: ['admin', 'user'], isAdmin: true,
        workingEmail: '', userId: 'u', email: '', username: ''
      });

      const roles = service.getUserRoles();
      expect(roles).toEqual(['admin', 'user']);
    });

    it('should return empty array when no profile exists', () => {
      (service as unknown as { userProfileSubject: BehaviorSubject<UserProfile | null> }).userProfileSubject.next(null);

      const roles = service.getUserRoles();
      expect(roles).toEqual([]);
    });
  });

  // Initialization Tests
  describe('Initialization', () => {
    it('should initialize MSAL successfully', fakeAsync(() => {
      service.waitForInitialization();
      flushMicrotasks();

      expect(service.isLoggedIn()).toBeDefined();
    }));

    it('should handle initialization errors', fakeAsync(() => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.initialize.and.returnValue(Promise.reject(new Error('Init failed')));
      const consoleSpy = spyOn(console, 'error');

      new AuthService(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        msalService as any,
        TestBed.inject(Router),
        TestBed.inject(ProfileService)
      );

      flushMicrotasks();

      expect(consoleSpy).toHaveBeenCalledWith('❌ MSAL initialization failed:', jasmine.any(Error));
    }));

    it('should only initialize once', fakeAsync(() => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;

      service.waitForInitialization();
      service.waitForInitialization();
      flushMicrotasks();

      expect(msalService.instance.initialize).toHaveBeenCalledTimes(1);
    }));
  });

  // Token Cache and Debug Tests
  describe('Token Cache and Debug', () => {
    xit('should get all tokens', fakeAsync(() => {
      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idToken: 'id-token',
        idTokenClaims: {}
      }]);

      service.waitForInitialization().then(() => {
        service.getAllTokens().then(tokens => {
          expect(tokens.idToken).toBe('id-token');
          expect(tokens.accessToken).toBe('token');
        });
      });
      flushMicrotasks();
    }));

    it('should debug token cache', async () => {
      spyOn(console, 'log');
      await service.waitForInitialization();
      service.debugTokenCache();
      expect(console.log).toHaveBeenCalled();
    });

    it('should handle debug when not initialized', () => {
      spyOn(console, 'log');
      const newService = new AuthService(
        TestBed.inject(MsalService),
        TestBed.inject(Router),
        TestBed.inject(ProfileService)
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (newService as any).isInitialized = false;

      newService.debugTokenCache();

      expect(console.log).toHaveBeenCalledWith('🔐 MSAL not initialized');
    });
  });

  // Refresh Auth State Tests
  describe('Refresh Auth State', () => {
    it('should refresh auth state', async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn(service as any, 'checkLoginStatus');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn(service as any, 'acquireInitialTokens').and.returnValue(Promise.resolve());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn(service as any, 'fetchUserProfile').and.returnValue(Promise.resolve());

      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.getAllAccounts.and.returnValue([{
        homeAccountId: 'home-id',
        environment: 'env',
        tenantId: 'tenant-id',
        username: 'user@example.com',
        localAccountId: 'local-id',
        name: 'Test User',
        idTokenClaims: {}
      }]);

      await service.refreshAuthState();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((service as any).checkLoginStatus).toHaveBeenCalled();
    });
  });

  // Load User Profile Tests
  describe('Load User Profile', () => {
    it('should load user profile manually', fakeAsync(() => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn(service as any, 'fetchUserProfile').and.returnValue(Promise.resolve());

      service.loadUserProfile();
      flushMicrotasks();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((service as any).fetchUserProfile).toHaveBeenCalled();
    }));
  });

  // Error Scenarios
  describe('Error Scenarios', () => {
    it('should handle missing MSAL initialization during login', fakeAsync(() => {
      const newService = new AuthService(
        TestBed.inject(MsalService),
        TestBed.inject(Router),
        TestBed.inject(ProfileService)
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (newService as any).isInitialized = false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (newService as any).initializationPromise = null;

      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.initialize.and.returnValue(Promise.reject(new Error('Init error')));

      newService.login().catch(error => {
        expect(error.message).toContain('MSAL not properly initialized');
      });
      flushMicrotasks();
    }));

    it('should handle missing MSAL initialization during logout', fakeAsync(() => {
      const newService = new AuthService(
        TestBed.inject(MsalService),
        TestBed.inject(Router),
        TestBed.inject(ProfileService)
      );
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (newService as any).isInitialized = false;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (newService as any).initializationPromise = null;

      const msalService = TestBed.inject(MsalService) as unknown as MockMsalService;
      msalService.instance.initialize.and.returnValue(Promise.reject(new Error('Init error')));

      newService.logout().catch(error => {
        expect(error.message).toContain('MSAL not properly initialized');
      });
      flushMicrotasks();
    }));
  });
});
