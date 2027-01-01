// Adds Firebase's google-services.json to the Android build once it's in the
// project folder (needed for push notifications on Android). Everything else
// lives in app.json.
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const file = path.join(__dirname, "google-services.json");
  if (fs.existsSync(file)) config.android = { ...config.android, googleServicesFile: "./google-services.json" };
  return config;
};
