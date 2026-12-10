import { TestBed } from '@angular/core/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from './auth.service';

interface TestUserProfile {
  roles?: string[];
}

class MockAuthService {
  waitForInitialization = jasmine.createSpy('waitForInitialization').and.resolveTo();
  isLoggedIn = jasmine.createSpy('isLoggedIn').and.returnValue(true);
  getUserProfile = jasmine
    .createSpy('getUserProfile')
    .and.returnValue({ roles: ['User'] } as TestUserProfile);
}

class MockRouter {
  parseUrl = jasmine
    .createSpy('parseUrl')
    .and.callFake((url: string) => ({ toString: () => url } as unknown as UrlTree));
}

describe('authGuard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useClass: MockAuthService },
        { provide: Router, useClass: MockRouter },
      ],
    });
  });

  it('leitet auf "/forbidden" um, wenn erforderliche Rollen fehlen', async () => {
    const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
    const stateSnapshot = {} as RouterStateSnapshot;
    const envInjector = TestBed.inject(EnvironmentInjector);

    const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));
    const router = TestBed.inject(Router) as unknown as MockRouter;
    expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
    expect(result.toString()).toBe('/forbidden');
  });

  // Authentication Tests
  describe('Authentication', () => {
    it('should allow access when user is logged in and no roles required', async () => {
      const routeSnapshot = { data: {} } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });

    it('should redirect to login when user is not logged in', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.isLoggedIn.and.returnValue(false);

      const routeSnapshot = { data: {} } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/login');
      expect(result.toString()).toBe('/login');
    });

    it('should wait for auth initialization before checking', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.waitForInitialization.calls.reset();

      const routeSnapshot = { data: {} } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(authService.waitForInitialization).toHaveBeenCalled();
    });
  });

  // Role-Based Access Control Tests
  describe('Role-Based Access Control', () => {
    it('should allow access when user has required role', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: ['User', 'Admin'] } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });

    it('should allow access when user has any of the required roles', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: ['User'] } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin', 'User', 'Editor'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });

    it('should deny access when user has no required roles', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: ['User'] } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin', 'Editor'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
      expect(result.toString()).toBe('/forbidden');
    });

    it('should allow access when no roles are required', async () => {
      const routeSnapshot = { data: { roles: [] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });

    it('should allow access when roles array is undefined', async () => {
      const routeSnapshot = { data: { roles: undefined } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });
  });

  // User Profile Tests
  describe('User Profile', () => {
    it('should redirect to login when profile is null but roles are required', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue(null);

      const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/login');
      expect(result.toString()).toBe('/login');
    });

    it('should redirect to forbidden when user roles is undefined', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: undefined } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
      expect(result.toString()).toBe('/forbidden');
    });

    it('should redirect to forbidden when user has empty roles array', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: [] } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
      expect(result.toString()).toBe('/forbidden');
    });
  });

  // Error Handling Tests
  describe('Error Handling', () => {
    it('should redirect to login on authentication error', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.waitForInitialization.and.rejectWith(new Error('Auth error'));

      const routeSnapshot = { data: {} } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/login');
      expect(result.toString()).toBe('/login');
    });

    it('should log error to console when guard fails', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.waitForInitialization.and.rejectWith(new Error('Init error'));
      spyOn(console, 'error');

      const routeSnapshot = { data: {} } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(console.error).toHaveBeenCalledWith('Auth guard error:', jasmine.any(Error));
    });
  });

  // Edge Cases
  describe('Edge Cases', () => {
    it('should handle route with no data property', async () => {
      const routeSnapshot = {} as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(result).toBe(true);
    });

    it('should handle case-sensitive role matching', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({ roles: ['admin'] } as TestUserProfile);

      const routeSnapshot = { data: { roles: ['Admin'] } } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      // Should not match due to case sensitivity
      expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
      expect(result.toString()).toBe('/forbidden');
    });

    it('should handle multiple roles correctly', async () => {
      const authService = TestBed.inject(AuthService) as unknown as MockAuthService;
      authService.getUserProfile.and.returnValue({
        roles: ['User', 'Editor', 'Moderator']
      } as TestUserProfile);

      const routeSnapshot = {
        data: { roles: ['Admin', 'SuperUser'] }
      } as unknown as ActivatedRouteSnapshot;
      const stateSnapshot = {} as RouterStateSnapshot;
      const envInjector = TestBed.inject(EnvironmentInjector);
      const router = TestBed.inject(Router) as unknown as MockRouter;

      const result = await runInInjectionContext(envInjector, () => authGuard(routeSnapshot, stateSnapshot));

      expect(router.parseUrl).toHaveBeenCalledWith('/forbidden');
      expect(result.toString()).toBe('/forbidden');
    });
  });
});