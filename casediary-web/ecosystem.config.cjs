// PM2 Production Cluster Configuration for Hostinger VPS
// Master reference: docs/ENGINEERING_AND_DESIGN_RULEBOOK.md (Section 6.2)

module.exports = {
  apps: [
    {
      name: "casediary-web",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      instances: "max", // Scale across all available CPU cores
      exec_mode: "cluster",
      max_memory_restart: "1G",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
    },
  ],
};

