// Adds a build number so each CI build can install over the previous one.
module.exports = ({ config }) => ({
  ...config,
  android: {
    ...config.android,
    versionCode: Number(process.env.BUILD_NUMBER || 1),
  },
});
