import type { NextRequest } from 'next/server';
import { callBackend, failure, sessionResponse, type BackendAuthData } from '@/lib/auth/bff';

export async function POST(request: NextRequest) {
  const payload: unknown = await request.json().catch(() => null);
  if (!payload || typeof payload !== 'object') return failure(400, 'Invalid request body');

  const { status, body } = await callBackend<BackendAuthData>('/auth/register', {
    method: 'POST',
    body: payload,
  });
  if (!body.success || !body.data.user) {
    return failure(status, body.message, !body.success ? body.errors : undefined);
  }
  return sessionResponse(201, body.data, body.data.user.role);
}
