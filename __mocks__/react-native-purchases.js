export default {
  configure: jest.fn(),
  setLogLevel: jest.fn(),
  getOfferings: jest.fn().mockResolvedValue({
    current: null,
    all: {}
  }),
  purchasePackage: jest.fn().mockResolvedValue({
    customerInfo: { entitlements: { all: {} } }
  }),
  restorePurchases: jest.fn().mockResolvedValue({
    customerInfo: { entitlements: { all: {} } }
  }),
  syncPurchases: jest.fn().mockResolvedValue(undefined),
  getCustomerInfo: jest.fn().mockResolvedValue({
    entitlements: { all: {} }
  }),
  addCustomerInfoUpdateListener: jest
    .fn()
    .mockReturnValue({ remove: jest.fn() })
}

export const LOG_LEVEL = {
  VERBOSE: 0,
  DEBUG: 1,
  INFO: 2,
  WARN: 3,
  ERROR: 4
}

// RevenueCat's own error codes; tests assert against the constant, not a
// magic number.
export const PURCHASES_ERROR_CODE = {
  UNKNOWN_ERROR: '0',
  PURCHASE_CANCELLED_ERROR: '1',
  STORE_PROBLEM_ERROR: '2',
  PURCHASE_NOT_ALLOWED_ERROR: '3',
  PURCHASE_INVALID_ERROR: '4',
  PRODUCT_NOT_FOUND_ERROR: '5',
  PRODUCT_ALREADY_PURCHASED_ERROR: '6',
  RECEIPT_ALREADY_IN_USE_ERROR: '7',
  INVALID_RECEIPT_ERROR: '8',
  MISSING_RECEIPT_FILE_ERROR: '9',
  NETWORK_ERROR: '10',
  INVALID_CREDENTIALS_ERROR: '11',
  UNEXPECTED_BACKEND_RESPONSE_ERROR: '12',
  RECEIPT_SET_IN_PROGRESS_ERROR: '13',
  OPERATION_ALREADY_IN_PROGRESS_ERROR: '14',
  OPERATION_FROM_ANOTHER_APP_ERROR: '15',
  CUSTOMER_INFO_ERROR: '16',
  CONFIGURATION_ERROR: '17',
  UNKNOWN_BACKEND_ERROR: '18',
  BILLING_ISSUE_ERROR: '20',
  INSUFFICIENT_BALANCE_ERROR: '21',
  PAYMENT_PENDING_ERROR: '22'
}
