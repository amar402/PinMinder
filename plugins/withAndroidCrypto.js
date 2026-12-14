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
            // Patch transitive Android runtime packages without downgrading future versions.
            if ([details.requested.group, details.requested.name, details.requested.version].join(':') == 'com.google.code.gson:gson:2.8.6') {
                details.useVersion '2.13.2'
                details.because 'GHSA-4jrv-ppp4-jm57'
            }
            if ([details.requested.group, details.requested.name, details.requested.version].join(':') == 'commons-io:commons-io:1.4') {
                details.useVersion '2.22.0'
                details.because 'GHSA-gwrp-pvrq-jmwv'
            }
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
