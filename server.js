const express = require('express');
const https = require('https');
const crypto = require('crypto');
const axios = require('axios');
const cors = require('cors');
const path = require('path');
require('dotenv').config({ override: true });

const app = express();
const port = process.env.PORT || 4000;

const SAP_LOGIN_URL = process.env.SAP_LOGIN_URL;
const SAP_USER = process.env.SAP_USER;
const SAP_PASS = process.env.SAP_PASS;
const SAP_INVOICE_PDF_URL =
  process.env.SAP_INVOICE_PDF_URL ||
  'http://172.17.19.24:8000/sap/bc/srt/scs/sap/zws_form_sdr?sap-client=100';
const PASSWORD_HASH_MODE = process.env.PASSWORD_HASH_MODE || 'plain';
const USE_MOCK_DATA = process.env.USE_MOCK_DATA === 'true'; // Add this flag

console.log('Loaded environment: USE_MOCK_DATA=' + process.env.USE_MOCK_DATA);
console.log('Loaded environment: SAP_PROFILE_URL=' + process.env.SAP_PROFILE_URL);
console.log('Loaded environment: SAP_INVOICE_PDF_URL=' + SAP_INVOICE_PDF_URL);

if (!SAP_LOGIN_URL || !SAP_USER || !SAP_PASS) {
  console.warn('Missing SAP environment variables. Please configure .env with SAP_USER, SAP_PASS, and SAP_LOGIN_URL.');
}

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Mock data functions


app.post('/api/login', async (req, res) => {
  try {
    const { customerId, password } = req.body;
    if (!customerId || !password) {
      return res.status(400).json({ status: 'E', message: 'Customer ID and password are required.' });
    }

    const fixedCustomerId = formatCustomerId(customerId);
    if (USE_MOCK_DATA) {
      return res.json({ status: 'S', message: 'Mock login successful.', customerId: fixedCustomerId });
    }

    const passwordPayload = hashPassword(password);
    const xmlBody = buildSoapEnvelope(fixedCustomerId, passwordPayload, 'ZCP_CUSTOMER_LOGIN_FM');
    const sapResponse = await axios.post(SAP_LOGIN_URL, xmlBody, {
      headers: {
        'Content-Type': 'text/xml; charset=UTF-8',
        SOAPAction: '',
      },
      auth: {
        username: SAP_USER,
        password: SAP_PASS,
      },
      timeout: 20000,
      httpsAgent: new https.Agent({
        rejectUnauthorized: process.env.SAP_ALLOW_SELF_SIGNED !== 'true',
      }),
    });

    const text = sapResponse.data;
    const status = extractSoapTag(text, 'P_STATUS') || 'E';
    const message = extractSoapTag(text, 'P_MSG') || 'Unable to parse SAP response.';

    res.json({ status, message });
  } catch (error) {
    const message =
      error?.response?.data?.message ||
      (typeof error?.response?.data === 'string' && error.response.data) ||
      error?.message ||
      'SAP connection failed.';
    res.status(500).json({ status: 'E', message: String(message) });
  }
});

/**
 * Sales Orders Dashboard API
 * Service: ZWS_DASH_SALES_SDR
 * Function: ZCP_FM_CUST_SALES
 */
app.post('/api/dashboard/sales', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    let data;
    if (USE_MOCK_DATA) {
      // Use mock data for development/testing
      data = getMockSalesData(customerId);
      res.json({ data, message: 'Sales orders retrieved successfully (mock data).' });
    } else {
      // Use real SAP service
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_SALES');
      const sapResponse = await callSapService(
        process.env.SAP_SALES_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_dash_sales_sdr'),
        xmlBody
      );
      data = parseSalesResponse(sapResponse);
      res.json({ data, message: 'Sales orders retrieved successfully.' });
    }
  } catch (error) {
    console.error('Sales API error:', error.message);
    if (USE_MOCK_DATA) {
      // Fallback to mock data even on error
      const data = getMockSalesData(req.body.customerId);
      res.json({ data, message: 'Sales orders retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch sales orders.' });
    }
  }
});

/**
 * Deliveries Dashboard API
 * Service: ZWS_DASH_DELIVERY_SDR
 * Function: ZCP_FM_CUST_DELIVERY
 */
app.post('/api/dashboard/delivery', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    let data;
    if (USE_MOCK_DATA) {
      // Use mock data for development/testing
      data = getMockDeliveryData(customerId);
      res.json({ data, message: 'Deliveries retrieved successfully (mock data).' });
    } else {
      // Use real SAP service
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_DELIVERY');
      const sapResponse = await callSapService(
        process.env.SAP_DELIVERY_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_dash_delivery_sdr'),
        xmlBody
      );
      data = parseDeliveryResponse(sapResponse);
      res.json({ data, message: 'Deliveries retrieved successfully.' });
    }
  } catch (error) {
    console.error('Delivery API error:', error.message);
    if (USE_MOCK_DATA) {
      // Fallback to mock data even on error
      const data = getMockDeliveryData(req.body.customerId);
      res.json({ data, message: 'Deliveries retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch deliveries.' });
    }
  }
});

/**
 * Inquiries Dashboard API
 * Service: ZWS_DASH_INQUIRY_SDR
 * Function: ZCP_FM_CUST_INQUIRY
 */
app.post('/api/dashboard/inquiry', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    let data;
    if (USE_MOCK_DATA) {
      // Use mock data for development/testing
      data = getMockInquiryData(customerId);
      res.json({ data, message: 'Inquiries retrieved successfully (mock data).' });
    } else {
      // Use real SAP service
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_INQUIRY');
      const sapResponse = await callSapService(
        process.env.SAP_INQUIRY_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_dash_inquiry_sdr'),
        xmlBody
      );
      data = parseInquiryResponse(sapResponse);
      res.json({ data, message: 'Inquiries retrieved successfully.' });
    }
  } catch (error) {
    console.error('Inquiry API error:', error.message);
    if (USE_MOCK_DATA) {
      // Fallback to mock data even on error
      const data = getMockInquiryData(req.body.customerId);
      res.json({ data, message: 'Inquiries retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch inquiries.' });
    }
  }
});

app.post('/api/profile', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ message: 'Customer ID is required.' });
    }

    if (USE_MOCK_DATA) {
      // Use mock data for development/testing
      const data = getMockProfileData(customerId);
      res.json(data);
    } else {
      // Use real SAP service
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_PROFILE');
      const sapResponse = await callSapService(
        process.env.SAP_PROFILE_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_profile_sdr'),
        xmlBody
      );
      const data = parseProfileResponse(sapResponse);
      res.send(data);
    }
  } catch (error) {
    console.error('Profile API error:', error.message);
    if (USE_MOCK_DATA) {
      // Fallback to mock data even on error
      const data = getMockProfileData(req.body.customerId);
      res.json(data);
    } else {
      res.status(500).json({ message: 'Failed to fetch profile data.' });
    }
  }
});

/**
 * Finance Module - Invoice API
 * Service: ZWS_INVOICE_SDR
 * Function: ZCP_FM_CUST_INVOICE
 */
app.post('/api/finance/invoices', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    if (USE_MOCK_DATA) {
      const data = getMockInvoiceData(customerId);
      res.json({ data, message: 'Invoices retrieved successfully (mock data).' });
    } else {
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_INVOICE');
      const sapResponse = await callSapService(
        process.env.SAP_INVOICE_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_invoice_sdr'),
        xmlBody
      );
      console.log('DEBUG: Invoice SAP response XML:', sapResponse);
      const data = parseInvoiceResponse(sapResponse);
      res.json({ data, message: 'Invoices retrieved successfully.' });
    }
  } catch (error) {
    console.error('Invoice API error:', error.message);
    if (USE_MOCK_DATA) {
      const data = getMockInvoiceData(req.body.customerId);
      res.json({ data, message: 'Invoices retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch invoices.' });
    }
  }
});

app.post('/api/finance/invoice-pdf', async (req, res) => {
  try {
    const { customerId, invoiceNo } = req.body;
    if (!customerId) {
      return res.status(400).json({ success: false, message: 'Customer ID is required.' });
    }
    if (!invoiceNo) {
      return res.status(400).json({ success: false, message: 'Invoice number is required.' });
    }

    if (USE_MOCK_DATA) {
      return res.status(500).json({ success: false, message: 'Invoice PDF not available in mock mode.' });
    }

    if (!SAP_INVOICE_PDF_URL) {
      return res.status(500).json({ success: false, message: 'SAP invoice PDF endpoint is not configured.' });
    }

    const xmlBody = buildInvoicePdfSoapEnvelope(customerId, invoiceNo);
    console.log('DEBUG: Invoice PDF SOAP request:', xmlBody);
    const sapResponse = await callSapService(SAP_INVOICE_PDF_URL, xmlBody);
    console.log('DEBUG: Invoice PDF SAP response length:', sapResponse.length);

    const base64 = parseInvoicePdfResponse(sapResponse);
    const responsePayload = {
      success: true,
      invoiceNo,
      rawResponse: sapResponse,
    };

    if (base64 && base64.trim()) {
      responsePayload.base64 = base64.trim();
    }

    res.json(responsePayload);
  } catch (error) {
    console.error('Invoice PDF API error:', {
      status: error.response?.status,
      message: error.message || error,
      data: error.response?.data,
    });
    if (error.response?.data) {
      console.error('SAP raw response:', error.response.data);
    }
    res.status(500).json({ success: false, message: error.message || 'Unable to generate invoice PDF.' });
  }
});

/**
 * Finance Module - Aging API
 * Service: ZWS_AGING_SDR
 * Function: ZCP_FM_CUST_AGING
 */
app.post('/api/finance/aging', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    if (USE_MOCK_DATA) {
      const data = getMockAgingData(customerId);
      res.json({ data, message: 'Aging data retrieved successfully (mock data).' });
    } else {
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_AGING');
      const sapResponse = await callSapService(
        process.env.SAP_AGING_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_aging_sdr'),
        xmlBody
      );
      console.log('DEBUG: Aging SAP response XML:', sapResponse);
      const data = parseAgingResponse(sapResponse);
      res.json({ data, message: 'Aging data retrieved successfully.' });
    }
  } catch (error) {
    console.error('Aging API error:', error.message);
    if (USE_MOCK_DATA) {
      const data = getMockAgingData(req.body.customerId);
      res.json({ data, message: 'Aging data retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch aging data.' });
    }
  }
});

/**
 * Finance Module - Memo API (Credit/Debit)
 * Service: ZWS_MEMO_SDR
 * Function: ZCP_FM_CUST_MEMO
 */
app.post('/api/finance/memos', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ data: [], message: 'Customer ID is required.' });
    }

    if (USE_MOCK_DATA) {
      const data = getMockMemoData(customerId);
      res.json({ data, message: 'Memos retrieved successfully (mock data).' });
    } else {
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_MEMO');
      const sapResponse = await callSapService(
        process.env.SAP_MEMO_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_memo_sdr'),
        xmlBody
      );
      console.log('DEBUG: Memo SAP response XML:', sapResponse);
      const data = parseMemoResponse(sapResponse);
      res.json({ data, message: 'Memos retrieved successfully.' });
    }
  } catch (error) {
    console.error('Memo API error:', error.message);
    if (USE_MOCK_DATA) {
      const data = getMockMemoData(req.body.customerId);
      res.json({ data, message: 'Memos retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ data: [], message: 'Failed to fetch memos.' });
    }
  }
});

/**
 * Finance Module - Sales Summary API
 * Service: ZWS_SALES_SUM_SDR
 * Function: ZCP_FM_CUST_SALES_SUM
 */
app.post('/api/finance/sales-summary', async (req, res) => {
  try {
    const { customerId } = req.body;
    if (!customerId) {
      return res.status(400).json({ total: '0', message: 'Customer ID is required.' });
    }

    if (USE_MOCK_DATA) {
      const total = getMockSalesTotal(customerId);
      res.json({ total, message: 'Sales summary retrieved successfully (mock data).' });
    } else {
      const xmlBody = buildDashboardSoapEnvelope(customerId, 'ZCP_FM_CUST_SALES_SUM');
      const sapResponse = await callSapService(
        process.env.SAP_SALES_SUM_URL || SAP_LOGIN_URL.replace('zws_login_sdr', 'zws_sales_sum_sdr'),
        xmlBody
      );
      const total = extractSoapTag(sapResponse, 'EV_TOTAL') || '0';
      res.json({ total, message: 'Sales summary retrieved successfully.' });
    }
  } catch (error) {
    console.error('Sales Summary API error:', error.message);
    if (USE_MOCK_DATA) {
      const total = getMockSalesTotal(req.body.customerId);
      res.json({ total, message: 'Sales summary retrieved successfully (fallback mock data).' });
    } else {
      res.status(500).json({ total: '0', message: 'Failed to fetch sales summary.' });
    }
  }
});

app.use(express.static(path.join(__dirname, 'dist/customer-portal-sdr')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist/customer-portal-sdr', 'index.html'));
});

app.listen(port, () => {
  console.log(`Backend proxy listening on http://localhost:${port}`);
});

function buildSoapEnvelope(customerId, password, functionModule = 'ZCP_CUSTOMER_LOGIN_FM') {
  if (functionModule === 'ZCP_CUSTOMER_LOGIN_FM') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:urn="urn:sap-com:document:sap:rfc:functions">
  <soapenv:Header/>
  <soapenv:Body>
    <urn:${functionModule}>
      <P_KUNNR>${escapeXml(customerId)}</P_KUNNR>
      <P_PASS>${escapeXml(password)}</P_PASS>
    </urn:${functionModule}>
  </soapenv:Body>
</soapenv:Envelope>`;
  }
  return '';
}

function buildDashboardSoapEnvelope(customerId, functionModule) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
                  xmlns:urn="urn:sap-com:document:sap:rfc:functions">
  <soapenv:Header/>
  <soapenv:Body>
    <urn:${functionModule}>
      <P_KUNNR>${escapeXml(customerId)}</P_KUNNR>
    </urn:${functionModule}>
  </soapenv:Body>
</soapenv:Envelope>`;
}

function buildInvoicePdfSoapEnvelope(customerId, invoiceNo) {
  const paddedInvoiceNo = invoiceNo ? escapeXml(invoiceNo.toString().padStart(10, '0')) : '';
  return `<?xml version="1.0" encoding="utf-8"?>\n` +
    `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:urn="urn:sap-com:document:sap:rfc:functions">\n` +
    ` <soapenv:Header/>\n` +
    ` <soapenv:Body>\n` +
    `   <urn:ZCP_FM_GET_INVOICE_PDF2>\n` +
    `      <P_VBELN>${paddedInvoiceNo}</P_VBELN>\n` +
    `   </urn:ZCP_FM_GET_INVOICE_PDF2>\n` +
    ` </soapenv:Body>\n` +
    `</soapenv:Envelope>`;
}

function parseInvoicePdfResponse(xml) {
  const base64Match = xml.match(/<EV_PDF_BASE64\s*[^>]*>([\s\S]*?)<\/EV_PDF_BASE64>/i);
  if (base64Match && base64Match[1]) {
    return base64Match[1].replace(/\s+/g, '').trim();
  }
  const fallbackMatch = xml.match(/<EV_PDF\s*[^>]*>([\s\S]*?)<\/EV_PDF>/i);
  return fallbackMatch ? fallbackMatch[1].replace(/\s+/g, '').trim() : '';
}

async function callSapService(url, soapBody) {
  const auth = {
    username: SAP_USER,
    password: SAP_PASS,
  };

  try {
    const response = await axios.post(url, soapBody, {
      headers: {
        'Content-Type': 'text/xml; charset=UTF-8',
        SOAPAction: '',
      },
      auth,
      timeout: 20000,
      httpsAgent: new https.Agent({
        rejectUnauthorized: process.env.SAP_ALLOW_SELF_SIGNED !== 'true',
      }),
    });

    return response.data;
  } catch (error) {
    console.error('SAP request failed:', {
      url,
      status: error.response?.status,
      statusText: error.response?.statusText,
      message: error.message,
      responseData: error.response?.data,
    });
    throw error;
  }
}

function parseSalesResponse(xml) {
  const rows = [];
  const regex = /<item>[\s\S]*?<\/item>/g;
  const matches = xml.match(regex) || [];

  matches.forEach((match) => {
    rows.push({
      salesDoc: extractSoapTag(match, 'SALES_DOC') || 'N/A',
      createdDate: extractSoapTag(match, 'CREATED_DATE') || 'N/A',
      netValue: extractSoapTag(match, 'NET_VALUE') || '0',
      currency: extractSoapTag(match, 'CURRENCY') || 'USD',
      status: extractSoapTag(match, 'STATUS') || 'pending',
    });
  });

  return rows;
}

function parseDeliveryResponse(xml) {
  const rows = [];
  const regex = /<item>[\s\S]*?<\/item>/g;
  const matches = xml.match(regex) || [];

  matches.forEach((match) => {
    rows.push({
      deliveryDoc: extractSoapTag(match, 'DELIVERY_DOC') || 'N/A',
      giDate: extractSoapTag(match, 'GI_DATE') || 'N/A',
      deliveryType: extractSoapTag(match, 'DELIVERY_TYPE') || 'N/A',
    });
  });

  return rows;
}

function parseInquiryResponse(xml) {
  const rows = [];
  const regex = /<item>[\s\S]*?<\/item>/g;
  const matches = xml.match(regex) || [];

  matches.forEach((match) => {
    rows.push({
      inquiryDoc: extractSoapTag(match, 'INQUIRY_DOC') || 'N/A',
      createdDate: extractSoapTag(match, 'CREATED_DATE') || 'N/A',
      docType: extractSoapTag(match, 'DOC_TYPE') || 'N/A',
    });
  });

  return rows;
}

function parseProfileResponse(xml) {
  return {
    customerId: extractSoapTag(xml, 'CUSTOMER_ID') || '',
    name: extractSoapTag(xml, 'NAME') || '',
    city: extractSoapTag(xml, 'CITY') || '',
    country: extractSoapTag(xml, 'COUNTRY') || '',
    street: extractSoapTag(xml, 'STREET') || '',
    postalCode: extractSoapTag(xml, 'POSTAL_CODE') || '',
    region: extractSoapTag(xml, 'REGION') || '',
    phone: extractSoapTag(xml, 'PHONE') || '',
    accountGroup: extractSoapTag(xml, 'ACCOUNT_GROUP') || '',
    createdOn: extractSoapTag(xml, 'CREATED_ON') || '',
    createdBy: extractSoapTag(xml, 'CREATED_BY') || ''
  };
}

function parseInvoiceResponse(xml) {
  const section = extractSoapTag(xml, 'ET_INVOICE') || extractSoapTag(xml, 'ITEMS') || xml;
  const matches = section.match(/<(?:[A-Za-z0-9_-]+:)?(?:INVOICE|item)[\s\S]*?<\/(?:[A-Za-z0-9_-]+:)?(?:INVOICE|item)>/g) || [];
  const invoices = [];

  matches.forEach((match) => {
    invoices.push({
      invoiceNo: extractSoapTag(match, 'INVOICE_NO') || extractSoapTag(match, 'DOC_NO') || '',
      billDate: extractSoapTag(match, 'BILL_DATE') || '',
      amount: extractSoapTag(match, 'AMOUNT') || '0',
      currency: extractSoapTag(match, 'CURRENCY') || 'INR',
      billType: extractSoapTag(match, 'BILL_TYPE') || ''
    });
  });

  return invoices;
}

function parseAgingResponse(xml) {
  const section = extractSoapTag(xml, 'ET_AGING') || extractSoapTag(xml, 'ITEMS') || xml;
  const matches = section.match(/<(?:[A-Za-z0-9_-]+:)?(?:AGING|item)[\s\S]*?<\/(?:[A-Za-z0-9_-]+:)?(?:AGING|item)>/g) || [];
  const aging = [];

  matches.forEach((match) => {
    const rawDueDate = extractSoapTag(match, 'DUE_DATE') || '';
    const rawBillDate = extractSoapTag(match, 'BILL_DATE') || '';
    const dueDate = formatDateString(rawDueDate) || rawDueDate;
    const billDate = formatDateString(rawBillDate) || rawBillDate;
    const fallbackDays = parseInt(extractSoapTag(match, 'DAYS_OVERDUE') || '0', 10);
    const daysOverdue = computeAgingDays(rawDueDate, rawBillDate, fallbackDays);

    aging.push({
      docNo: resolveAgingDocNo(match),
      amount: extractSoapTag(match, 'AMOUNT') || '0',
      dueDate,
      billDate,
      daysOverdue,
      agingBucket: formatAgingBucket(daysOverdue),
    });
  });

  return aging;
}

function resolveAgingDocNo(match) {
  const docNo = extractSoapTag(match, 'DOC_NO') || extractSoapTag(match, 'BILL_NO') || extractSoapTag(match, 'INVOICE_NO') || '';
  if (docNo) {
    return docNo;
  }

  const ebeln = extractSoapTag(match, 'EBELN');
  const ebelp = extractSoapTag(match, 'EBELP');
  const zeile = extractSoapTag(match, 'ZEILE');

  if (ebeln && ebelp) {
    return `${ebeln}/${ebelp}`;
  }
  if (zeile && ebelp) {
    return `Line ${zeile}/${ebelp}`;
  }
  if (ebelp) {
    return `Item ${ebelp}`;
  }
  if (ebeln) {
    return ebeln;
  }

  return 'N/A';
}

function computeAgingDays(dueDateStr, billDateStr, fallbackDays) {
  const dueDate = parseDateString(dueDateStr);
  const billDate = parseDateString(billDateStr);

  if (!dueDate || !billDate) {
    return fallbackDays;
  }

  const diff = billDate.getTime() - dueDate.getTime();
  return Math.round(diff / (1000 * 60 * 60 * 24));
}

function formatAgingBucket(daysOverdue) {
  if (daysOverdue < 0) {
    return 'Pre-due';
  }
  if (daysOverdue === 0) {
    return 'Current';
  }
  if (daysOverdue <= 30) {
    return '1-30';
  }
  if (daysOverdue <= 60) {
    return '31-60';
  }
  if (daysOverdue <= 90) {
    return '61-90';
  }
  return '90+';
}

function parseDateString(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    return null;
  }

  if (/^\d{8}$/.test(raw)) {
    return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`);
  }

  if (/^\d{14}$/.test(raw)) {
    return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}`);
  }

  if (/^\d{8}\s+\d{6}$/.test(raw)) {
    return new Date(`${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}T${raw.slice(9, 11)}:${raw.slice(11, 13)}:${raw.slice(13, 15)}`);
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return new Date(raw);
  }

  const dotMatch = raw.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
  if (dotMatch) {
    return new Date(`${dotMatch[3]}-${dotMatch[2]}-${dotMatch[1]}`);
  }

  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateString(value) {
  const date = parseDateString(value);
  if (!date) {
    return null;
  }

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseMemoResponse(xml) {
  const section = extractSoapTag(xml, 'ET_MEMO') || extractSoapTag(xml, 'ITEMS') || xml;
  const matches = section.match(/<(?:[A-Za-z0-9_-]+:)?(?:MEMO|item)[\s\S]*?<\/(?:[A-Za-z0-9_-]+:)?(?:MEMO|item)>/g) || [];
  const memos = [];

  matches.forEach((match) => {
    memos.push({
      docNo: extractSoapTag(match, 'DOC_NO') || '',
      billDate: extractSoapTag(match, 'BILL_DATE') || '',
      amount: extractSoapTag(match, 'AMOUNT') || '0',
      currency: extractSoapTag(match, 'CURRENCY') || 'INR',
      docType: extractSoapTag(match, 'DOC_TYPE') || ''
    });
  });

  return memos;
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hashPassword(password) {
  const mode = String(PASSWORD_HASH_MODE || 'plain').toLowerCase();
  if (['plain', 'none'].includes(mode)) {
    return String(password);
  }

  const [algorithm, encoding = 'hex'] = mode.split('-');
  const supportedAlgorithms = ['sha1', 'sha256', 'md5'];
  const supportedEncodings = ['hex', 'base64'];

  if (!supportedAlgorithms.includes(algorithm) || !supportedEncodings.includes(encoding)) {
    console.warn(`Unsupported PASSWORD_HASH_MODE '${mode}', falling back to plain text.`);
    return String(password);
  }

  return crypto.createHash(algorithm).update(String(password), 'utf8').digest(encoding);
}

function formatCustomerId(customerId) {
  const trimmed = String(customerId).trim();
  if (/^[0-9]+$/.test(trimmed) && trimmed.length <= 10) {
    return trimmed.padStart(10, '0');
  }
  return trimmed;
}

function extractSoapTag(xml, tagName) {
  const regex = new RegExp(`<(?:[A-Za-z0-9_-]+:)?${tagName}[^>]*>([\\s\\S]*?)<\\/(?:[A-Za-z0-9_-]+:)?${tagName}>`, 'i');
  const match = regex.exec(xml);
  return match ? match[1].trim() : '';
}
