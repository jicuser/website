import React, { useEffect, useState } from 'react';

/** QR encoding stays off the initial website bundle and never calls a third party. */
export default function FajrQr({ value, label = 'Check-in QR code' }) {
  const [result, setResult] = useState({ value: '', src: '', error: false });
  useEffect(() => {
    let active = true;
    setResult({ value, src: '', error: false });
    import('qrcode')
      .then((module) =>
        (module.default || module).toDataURL(value, {
          width: 320,
          margin: 3,
          errorCorrectionLevel: 'M',
          color: { dark: '#102f38', light: '#ffffff' },
        }),
      )
      .then((src) => {
        if (active) setResult({ value, src, error: false });
      })
      .catch(() => {
        if (active) setResult({ value, src: '', error: true });
      });
    return () => {
      active = false;
    };
  }, [value]);
  if (result.value !== value || !result.src)
    return (
      <p role="status">
        {result.error ? 'QR code unavailable. Use the link below.' : 'Preparing QR code…'}
      </p>
    );
  return <img className="fajr-qr" src={result.src} width="320" height="320" alt={label} />;
}
