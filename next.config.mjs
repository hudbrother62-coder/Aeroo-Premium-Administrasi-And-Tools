import {responseSecurityHeaders} from './lib/security-headers.mjs';
/** @type {import('next').NextConfig} */
const config={
 async headers(){return [{source:'/:path*',headers:responseSecurityHeaders}]}
};
export default config;
