import { HttpClient } from '@angular/common/http';
import { Injectable, computed, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  LoginRequest,
  LoginResponse,
  PasswordUpdateRequest,
  UserProfile,
  UserRegisterRequest,
  UserUpdateRequest,
} from '../../shared/models/user.model';

const TOKEN_KEY = 'neobanco.token';
const EMAIL_KEY = 'neobanco.email';
const NOMBRE_KEY = 'neobanco.nombre';

/**
 * Estado de sesión y comunicación con ms-auth-users. El token se guarda en
 * localStorage para sobrevivir recargas de página; el signal `email` se
 * inicializa leyendo ese mismo storage para que el guard/interceptor
 * dispongan del estado correcto incluso antes de cualquier llamada HTTP.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly apiUrl = environment.authApiUrl;

  private readonly emailSignal = signal<string | null>(localStorage.getItem(EMAIL_KEY));
  private readonly nombreSignal = signal<string | null>(localStorage.getItem(NOMBRE_KEY));

  readonly email = this.emailSignal.asReadonly();
  readonly nombre = this.nombreSignal.asReadonly();
  /** Nombre si está disponible, con email como respaldo mientras se carga el perfil. */
  readonly displayName = computed(() => this.nombreSignal() ?? this.emailSignal());
  readonly isAuthenticated = computed(() => this.emailSignal() !== null);

  constructor(private readonly http: HttpClient) {}

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  register(request: UserRegisterRequest): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/auth/register`, request);
  }

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/auth/login`, request).pipe(
      tap((response) => {
        localStorage.setItem(TOKEN_KEY, response.token);
        localStorage.setItem(EMAIL_KEY, response.email);
        this.emailSignal.set(response.email);
      }),
      // El login no devuelve el nombre, así que se completa con /auth/me.
      tap(() => this.me().subscribe((profile) => this.setNombre(profile.nombre))),
    );
  }

  logout(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
    localStorage.removeItem(NOMBRE_KEY);
    this.emailSignal.set(null);
    this.nombreSignal.set(null);
  }

  me(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.apiUrl}/auth/me`).pipe(
      tap((profile) => this.setNombre(profile.nombre)),
    );
  }

  updateProfile(request: UserUpdateRequest): Observable<UserProfile> {
    return this.http.put<UserProfile>(`${this.apiUrl}/auth/me`, request).pipe(
      tap((profile) => {
        localStorage.setItem(EMAIL_KEY, profile.email);
        this.emailSignal.set(profile.email);
        this.setNombre(profile.nombre);
      }),
    );
  }

  private setNombre(nombre: string): void {
    localStorage.setItem(NOMBRE_KEY, nombre);
    this.nombreSignal.set(nombre);
  }

  updatePassword(request: PasswordUpdateRequest): Observable<UserProfile> {
    return this.http.put<UserProfile>(`${this.apiUrl}/auth/me/password`, request);
  }
}
