import webVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [...webVitals, ...nextTs, { ignores: ['.next/**', 'out/**', 'next-env.d.ts'] }];

export default config;
