// Rebuild with swift icon.swift, then iconutil -c icns Fieldbook.iconset.
import AppKit

let folder = URL(fileURLWithPath: "Fieldbook.iconset")
try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
for points in [16, 32, 128, 256, 512] {
    for scale in 1...2 {
        let n = points * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n,
          bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
          colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        let graphics = NSGraphicsContext(bitmapImageRep: bitmap)!
        NSGraphicsContext.current = graphics
        let ctx = graphics.cgContext
        ctx.scaleBy(x: CGFloat(n)/1024, y: CGFloat(n)/1024)
        let tile = NSBezierPath(roundedRect: NSRect(x:100, y:100, width:824, height:824),
                                xRadius:186, yRadius:186)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width:0,height:-14), blur:26, color:NSColor.black.withAlphaComponent(0.22).cgColor)
        NSColor.white.setFill()
        tile.fill()
        ctx.restoreGState()
        NSGradient(starting: NSColor.white, ending: NSColor(srgbRed:0.955, green:0.947, blue:1, alpha:1))!.draw(in:tile,angle:-90)
        NSColor(srgbRed:103/255,green:70/255,blue:214/255,alpha:1).setFill()
        for (x,y) in [(232,542),(542,542),(232,232),(542,232)] {
            if x == 542 && y == 232 { NSColor(srgbRed:173/255,green:151/255,blue:1,alpha:1).setFill() }
            NSBezierPath(ovalIn:NSRect(x:x,y:y,width:250,height:250)).fill()
            if x == y {
                NSRect(x:x == 232 ? 357 : 542,y:y == 232 ? 357 : 542,width:125,height:125).fill()
            }
        }
        let suffix = scale == 2 ? "@2x" : ""
        let name = "icon_\(points)x\(points)\(suffix).png"
        try bitmap.representation(using:.png,properties:[:])!.write(to: folder.appendingPathComponent(name))
    }
}
