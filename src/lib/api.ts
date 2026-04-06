import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '@/lib/auth';

/**
 * Returns the authenticated session or throws a 401 NextResponse.
 */
export async function requireAuth() {
  const session = await getServerSession(authOptions);

  if (!session?.user?.id) {
    throw apiError('Authentication required', 401);
  }

  return session;
}

/**
 * Returns the authenticated session with a valid workspaceId,
 * or throws a 403 NextResponse if no workspace is associated.
 */
export async function requireWorkspace() {
  const session = await requireAuth();

  if (!session.user.workspaceId) {
    throw apiError('No workspace associated with this account', 403);
  }

  return session as typeof session & {
    user: typeof session.user & { workspaceId: string };
  };
}

/**
 * Creates a standardized JSON error response.
 */
export function apiError(
  message: string,
  status: number = 400,
  details?: Record<string, unknown>
): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: message,
      ...(details ? { details } : {}),
    },
    { status }
  );
}

/**
 * Creates a standardized JSON success response.
 */
export function apiSuccess<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json(
    {
      ok: true,
      data,
    },
    { status }
  );
}
