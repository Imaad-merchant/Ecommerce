/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@adpilot/db', '@adpilot/services', '@adpilot/config', '@adpilot/types'],
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'bcryptjs'],
  },
};

module.exports = nextConfig;
