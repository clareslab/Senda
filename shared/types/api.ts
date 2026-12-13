export interface ApiSuccess<TData> {
  success: true;
  data: TData;
  error: null;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface ApiFailure {
  success: false;
  data: null;
  error: ApiErrorBody;
}

export type ApiResponse<TData> = ApiSuccess<TData> | ApiFailure;

export interface AuthenticatedUser {
  firstName: string | null;
  username: string | null;
  timezone: string;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionCredentials {
  token: string;
  expiresAt: string;
}

export interface UpdateProfilePayload {
  onboardingCompleted: boolean;
}

export interface HealthStatus {
  status: "healthy";
}
