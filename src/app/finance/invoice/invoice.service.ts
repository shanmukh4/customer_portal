import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

export interface InvoicePdfResponse {
  success: boolean;
  invoiceNo: string;
  rawResponse: string;
  base64?: string;
  message?: string;
}

@Injectable({
  providedIn: 'root',
})
export class InvoiceService {
  private readonly endpoint = '/api/finance/invoice-pdf';

  constructor(private http: HttpClient) {}

  getInvoicePdf(customerId: string, invoiceNo: string): Observable<InvoicePdfResponse> {
    const trimmedInvoiceNo = (invoiceNo || '').toString().trim();
    const paddedInvoiceNo = trimmedInvoiceNo.padStart(10, '0');

    console.log('Selected Invoice:', trimmedInvoiceNo);
    console.log('Padded Invoice for SOAP:', paddedInvoiceNo);

    return this.http
      .post<InvoicePdfResponse>(this.endpoint, {
        customerId,
        invoiceNo: paddedInvoiceNo,
      })
      .pipe(
        map((response) => {
          if (!response.success) {
            throw new Error(response.message || `Failed to fetch invoice PDF for ${trimmedInvoiceNo}`);
          }
          return response;
        }),
        catchError((error) => {
          const message =
            error?.error?.message ||
            error?.message ||
            `Failed to fetch invoice PDF for ${trimmedInvoiceNo}`;
          return throwError(() => new Error(message));
        })
      );
  }
}
