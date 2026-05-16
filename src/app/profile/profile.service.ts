import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, catchError, throwError } from 'rxjs';

export interface ProfileData {
  customerId: string;
  name: string;
  city: string;
  country: string;
  street: string;
  postalCode: string;
  region: string;
  phone: string;
  accountGroup: string;
  createdOn: string;
  createdBy: string;
}

@Injectable({
  providedIn: 'root',
})
export class ProfileService {
  private serviceUrl = '/api/profile';

  constructor(private http: HttpClient) {}

  /**
   * Fetches customer profile data from SAP SOAP service.
   * Sends customer ID from sessionStorage and parses XML response.
   */
  getProfile(customerId: string): Observable<ProfileData> {
    return this.http
      .post<ProfileData>(this.serviceUrl, { customerId })
      .pipe(
        map((response) => response),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Unable to fetch profile data.';
          return throwError(() => ({ message }));
        })
      );
  }
}