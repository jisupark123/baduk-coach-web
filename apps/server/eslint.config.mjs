import nodeConfig from '@baduk-coach/eslint-config/node';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig(globalIgnores(['dist', 'node_modules', 'supabase/.temp/**']), nodeConfig);
