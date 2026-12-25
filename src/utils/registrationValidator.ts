export interface CustomerRegistrationInput {
  fullName: string;
  email: string;
  phone: string;
}

export interface CustomerRegistrationValidation {
  valid: boolean;
  error?: string;
  normalized?: {
    fullName: string;
    email: string;
    phone: string;
  };
}

export function validateCustomerRegistration(
  input: CustomerRegistrationInput
): CustomerRegistrationValidation {
  const fullName = (input.fullName || '').trim().replace(/\s+/g, ' ');
  const email = (input.email || '').trim().toLowerCase();
  const phone = (input.phone || '').trim().replace(/\s+/g, ' ');

  if (fullName.length < 2) {
    return { valid: false, error: 'Please enter your full name (at least 2 characters).' };
  }
  if (fullName.length > 120) {
    return { valid: false, error: 'Full name must be 120 characters or fewer.' };
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  if (!email || email.length < 5 || email.length > 254 || !emailRegex.test(email)) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }

  const digitsOnly = phone.replace(/\D/g, '');
  if (digitsOnly.length < 7 || digitsOnly.length > 15 || phone.length > 40) {
    return { valid: false, error: 'Please enter a valid phone number (7–15 digits).' };
  }

  if (!/^[+\d()\s.-]+$/.test(phone)) {
    return { valid: false, error: 'Phone number can only include digits, spaces, +, -, and parentheses.' };
  }

  return {
    valid: true,
    normalized: {
      fullName,
      email,
      phone,
    },
  };
}
