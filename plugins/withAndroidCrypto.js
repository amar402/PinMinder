const { withProjectBuildGradle } = require('expo/config-plugins');

// expo-sqlite 58 uses OpenSSL 3.3 for SQLCipher. Keep the same Prefab
// provider and move just that dependency to a maintained LTS release.
module.exports = config => withProjectBuildGradle(config, mod => {
  const marker = '// PinMinder SQLCipher OpenSSL';
  if (!mod.modResults.contents.includes(marker)) {
    mod.modResults.contents += `
${marker}
subprojects {
    configurations.configureEach {
        resolutionStrategy.eachDependency { details ->
            if (details.requested.group == 'io.github.ronickg' &&
                details.requested.name == 'openssl' &&
                details.requested.version == '3.3.2-1') {
                details.useVersion '3.5.10-1'
                details.because 'Use OpenSSL 3.5 LTS for SQLCipher'
            }
        }
    }
}
`;
  }
  return mod;
});
