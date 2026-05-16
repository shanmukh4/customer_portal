import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';

export interface SalesOrder {
  salesDoc: string;
  createdDate: string;
  netValue: string;
  currency: string;
  status: string;
}

export interface Delivery {
  deliveryDoc: string;
  giDate: string;
  deliveryType: string;
}

export interface Inquiry {
  inquiryDoc: string;
  createdDate: string;
  docType: string;
}

export interface DashboardResponse {
  data: any[];
  message: string;
}

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  constructor(private http: HttpClient) {}

  private normalizeResponse(response: any): { data: any[]; message: string } {
    if (Array.isArray(response)) {
      return {
        data: response,
        message: 'Data retrieved',
      };
    }

    return {
      data: response?.data || [],
      message: response?.message || 'Data retrieved',
    };
  }

  /**
   * Fetch Sales Orders from SAP via SOAP service
   * Service: ZWS_DASH_SALES_SDR
   * Function Module: ZCP_FM_CUST_SALES
   */
  getSalesOrders(customerId: string): Observable<DashboardResponse> {
    return this.http
      .post<any>('/api/dashboard/sales', {
        customerId,
      })
      .pipe(
        map((response) => this.normalizeResponse(response)),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch sales orders';
          return throwError(() => ({ message }));
        })
      );
  }

  /**
   * Fetch Deliveries from SAP via SOAP service
   * Service: ZWS_DASH_DELIVERY_SDR
   * Function Module: ZCP_FM_CUST_DELIVERY
   */
  getDeliveries(customerId: string): Observable<DashboardResponse> {
    return this.http
      .post<any>('/api/dashboard/delivery', {
        customerId,
      })
      .pipe(
        map((response) => {
          const normalized = this.normalizeResponse(response);
          return {
            data: normalized.data,
            message: normalized.message || 'Delivery data retrieved',
          };
        }),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch deliveries';
          return throwError(() => ({ message }));
        })
      );
  }

  /**
   * Fetch Inquiries from SAP via SOAP service
   * Service: ZWS_DASH_INQUIRY_SDR
   * Function Module: ZCP_FM_CUST_INQUIRY
   */
  getInquiries(customerId: string): Observable<DashboardResponse> {
    return this.http
      .post<any>('/api/dashboard/inquiry', {
        customerId,
      })
      .pipe(
        map((response) => {
          const normalized = this.normalizeResponse(response);
          return {
            data: normalized.data,
            message: normalized.message || 'Inquiry data retrieved',
          };
        }),
        catchError((error) => {
          const message =
            error?.error?.message || error?.message || 'Failed to fetch inquiries';
          return throwError(() => ({ message }));
        })
      );
  }
}
