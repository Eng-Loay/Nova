'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="ar" dir="rtl">
      <body style={{ margin: 0, background: '#020617', color: '#fff', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div style={{ textAlign: 'center', maxWidth: 420 }}>
            <h1 style={{ fontSize: 20, marginBottom: 12 }}>حدث خطأ في التطبيق</h1>
            <p style={{ fontSize: 14, color: '#94a3b8', marginBottom: 20 }}>{error.message}</p>
            <button
              type="button"
              onClick={() => reset()}
              style={{ background: '#2563eb', border: 'none', color: '#fff', padding: '10px 16px', borderRadius: 8, cursor: 'pointer' }}
            >
              إعادة المحاولة
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
