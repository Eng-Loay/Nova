'use client';

import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-semibold">حدث خطأ</h1>
        <p className="text-sm text-slate-400">{error.message || 'Something went wrong'}</p>
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm hover:bg-blue-500"
        >
          إعادة المحاولة
        </button>
      </div>
    </div>
  );
}
