// pocket-review's Linux entry point: a GTK4 window running the React Native
// component registered as "pocket-review".
//
// Debug builds load the JS from Metro (npx react-native start); Release
// builds load index.bundle.js next to the executable. See
// rngtk/App.h for the command-line options (--smoke, --bundle, ...).
#include <rngtk/App.h>
#include <rngtk/Autolinking.h>

int main(int argc, char **argv) {
  rngtk::AppOptions options;
  options.appId = "com.pocketreview";
  options.title = "Pocket Review";
  options.moduleName = "pocket-review";
  options.width = 390;
  options.height = 844;
  // Native modules and components of the app's libraries (autolinked by
  // run-linux).
  options.packages = rngtk::autolinkedPackages();
  return rngtk::runApp(argc, argv, options);
}
