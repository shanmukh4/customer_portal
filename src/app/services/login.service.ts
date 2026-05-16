import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, throwError } from 'rxjs';
import { environment } from '../../environments/environment';

export interface LoginResult {
  status: string;
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class LoginService {
  private serviceUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  /**
   * Sends login credentials to the backend proxy. The Express proxy builds the SAP SOAP request,
   * forwards it to the SAP SOAP RFC service, and returns the parsed status and message.
   */
  login(customerId: string, password: string): Observable<LoginResult> {
    return this.http
      .post<LoginResult>(this.serviceUrl, { customerId, password })
      .pipe(
        map((response) => ({
          status: response.status || 'E',
          message: response.message || 'Login failed. Please try again.',
        })),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Unable to connect to the login service.';
          return throwError(() => ({ message }));
        })
      );
  }
}
