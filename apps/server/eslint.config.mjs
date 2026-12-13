import nodeConfig from '@next-hansu/eslint-config/node';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(globalIgnores(['dist', 'node_modules', 'supabase/.temp/**']), nodeConfig);
