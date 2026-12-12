import nodeConfig from '@baduk-coach/eslint-config/node';
import { defineConfig, globalIgnores } from 'eslint/config';

/**
 * 레포 루트 파일(scripts/dev, packages/* 설정 프리셋, 루트 설정 파일) 검사.
 * 프로젝트(apps/*)와 자체 검사 스크립트가 있는 패키지(packages/contracts)는 각 폴더의 eslint 설정으로 따로 검사한다.
 */
export default defineConfig(globalIgnores(['apps/**', 'packages/contracts/**', 'temp/**']), nodeConfig);
