// The UIKit app around Blood's BloodViewController: one scene, one window. Blood's host keeps to
// the safe area and above the keyboard itself.
#import <UIKit/UIKit.h>
#import "BloodViewController.h"
#import "BloodApp.h"

// Called by the patched host after each event: Blood's iOS host has no clipboard.
void pr_after_event(uint64_t handle) {
    uint64_t size = blood_ios_copied(handle, NULL, 0);
    if (!size) return;
    NSMutableData *data = [NSMutableData dataWithLength:size];
    if (blood_ios_copied(handle, data.mutableBytes, data.length) != size) return;
    UIPasteboard.generalPasteboard.string =
        [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
}

@interface SceneDelegate : UIResponder <UIWindowSceneDelegate>
@property(nonatomic) UIWindow *window;
@end

@implementation SceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session
      options:(UISceneConnectionOptions *)options {
    NSURL *state = [NSFileManager.defaultManager.temporaryDirectory
        URLByAppendingPathComponent:@"state"];
    self.window = [[UIWindow alloc] initWithWindowScene:(UIWindowScene *)scene];
    self.window.backgroundColor = UIColor.whiteColor;
    self.window.rootViewController = [[BloodViewController alloc] initWithSnapshotURL:state];
    [self.window makeKeyAndVisible];
}
@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@end
@implementation AppDelegate
@end

int main(int argc, char *argv[]) {
    @autoreleasepool {
        return UIApplicationMain(argc, argv, nil, NSStringFromClass(AppDelegate.class));
    }
}
