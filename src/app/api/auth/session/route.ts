import { NextResponse } from 'next/server';
import { getCurrentSessionUser, isAdminRole } from '@/lib/auth/session';
import { getAccountProfilePrefs } from '@/lib/auth/profile-prefs';
import { isExplicitThemeValue, resolveExplicitTheme } from '@/lib/theme/resolve';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentSessionUser();
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    const prefs = await getAccountProfilePrefs(user.id).catch(() => null);
    const hasExplicitThemePreference = Boolean(
      prefs && isExplicitThemeValue(prefs.themePreference) && prefs.updatedAt !== new Date(0).toISOString()
    );
    const themePreference = resolveExplicitTheme(prefs?.themePreference);

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          planCode: user.planCode,
          role: user.role,
          segment: user.segment,
          isAdmin: isAdminRole(user.role),
          themePreference,
          hasExplicitThemePreference,
          accentPreset: prefs?.accentPreset ?? 'violet',
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json(
      { authenticated: false, user: null, error: 'Database service is temporarily unavailable.' },
      { status: 503 }
    );
  }
}
