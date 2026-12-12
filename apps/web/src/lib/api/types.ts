/** Backend response envelope (see backend errorHandler + controllers). */
export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  message: string;
  errors?: FieldError[];
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure;

export type UserRole = 'customer' | 'owner' | 'rider' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
}
