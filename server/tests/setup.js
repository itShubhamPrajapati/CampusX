process.env.NODE_ENV = 'test';
process.env.APP_ENV = 'development';
process.env.MONGODB_URI = '';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_campusx_jwt_access_key_9f8e7d6c5b4a32109876';
process.env.OTP_PEPPER =
  process.env.OTP_PEPPER || 'test_campusx_otp_pepper_9182736455';
process.env.MAIL_MODE = 'console';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.ALLOW_MANUAL_COLLEGE_VERIFICATION = 'true';
process.env.BOOKING_REQUEST_TTL_HOURS = '24';
process.env.ACCEPTED_BOOKING_TTL_HOURS = '24';
process.env.DEFAULT_CAMPUS_TIMEZONE = 'Asia/Kolkata';
process.env.MOCK_PAYMENTS_ENABLED = 'true';
process.env.PAYMENT_PROVIDER = process.env.PAYMENT_PROVIDER || 'mock';
process.env.RAZORPAY_MODE = 'test';
process.env.RAZORPAY_CURRENCY = 'INR';
process.env.QR_HANDOVER_TTL_MINUTES = '10';
process.env.MAX_DISPUTE_EVIDENCE_IMAGES = '3';
process.env.MAX_DISPUTE_EVIDENCE_IMAGE_SIZE_MB = '5';
process.env.SERVICE_ORDER_REQUEST_TTL_HOURS = '24';
process.env.SERVICE_ORDER_PAYMENT_TTL_HOURS = '24';
process.env.SERVICE_MAX_PRICE_PAISE = '5000000';
process.env.MAX_SERVICE_ORDER_FILES = '5';
process.env.MAX_SERVICE_ORDER_FILE_SIZE_MB = '20';
process.env.SOCKET_MESSAGE_RATE_LIMIT_PER_MIN = '30';
process.env.REVIEW_EDIT_WINDOW_MINUTES = '15';
