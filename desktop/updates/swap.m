// Unprivileged Mac updater. Swap two complete, adjacent application bundles
// in one filesystem operation after the running app releases its profile.
#import <Foundation/Foundation.h>
#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <unistd.h>

static BOOL launch(NSString *bundle, NSString *profile) {
  NSTask *open = [NSTask new];
  open.executableURL = [NSURL fileURLWithPath:@"/usr/bin/open"];
  open.arguments = @[@"-n", bundle, @"--args", [@"--user-data-dir=" stringByAppendingString:profile]];
  if (![open launchAndReturnError:nil]) return NO;
  [open waitUntilExit];
  return open.terminationStatus == 0;
}

static BOOL swap(NSString *a, NSString *b) {
  return renamex_np(a.fileSystemRepresentation, b.fileSystemRepresentation, RENAME_SWAP) == 0;
}

int main(int argc, const char **argv) {
  @autoreleasepool {
    if (argc != 4) return 2;
    NSFileManager *files = NSFileManager.defaultManager;
    pid_t parent = (pid_t)strtol(argv[1], NULL, 10);
    if (parent < 2 || parent != getppid()) return 3;
    NSString *app = NSBundle.mainBundle.bundlePath.stringByResolvingSymlinksInPath;
    NSString *base = app.stringByDeletingLastPathComponent;
    NSString *stage = [NSString stringWithUTF8String:argv[2]].stringByResolvingSymlinksInPath;
    NSString *profile = [NSString stringWithUTF8String:argv[3]];
    NSString *receipt = [profile stringByAppendingPathComponent:@"pending-update.json"];
    NSString *next = [stage stringByAppendingPathComponent:@"MLS Fieldbook.app"];
    if (![app.lastPathComponent isEqualToString:@"MLS Fieldbook.app"] ||
        ![stage.stringByDeletingLastPathComponent isEqualToString:base] ||
        ![stage.lastPathComponent hasPrefix:@".fieldbook-update-"] ||
        ![next.stringByResolvingSymlinksInPath isEqualToString:next] ||
        ![files fileExistsAtPath:next] || ![files fileExistsAtPath:receipt]) return 4;
    // The parent will quit only after confirming the helper is running.
    puts("ready");
    fflush(stdout);
    close(STDOUT_FILENO);
    for (int i=0; i<600 && kill(parent,0)==0; ++i) usleep(100000);
    if (kill(parent,0)==0 || errno!=ESRCH) return 5;
    if (!swap(app,next)) { launch(app,profile); return 6; }
    if (!launch(app, profile)) {
      if (swap(app,next)) launch(app,profile);
      return 7;
    }
    // Never remove the former app until the replacement has displayed its UI.
    for (int i=0; i<1200; ++i) {
      if (![files fileExistsAtPath:receipt]) {
        [files removeItemAtPath:next error:nil];
        rmdir(stage.fileSystemRepresentation);
        return 0;
      }
      usleep(100000);
    }
    return 8;
  }
}
