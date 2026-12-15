// Encodes demo-output/timeline.json (+ frames/) into an H.264 MP4 with
// AVFoundation, so no ffmpeg is needed. Optional narration audio is muxed in.
//
//   swift scripts/demo/encode.swift demo-output [narration.mp3]
import AVFoundation
import CoreGraphics
import Foundation
import ImageIO

struct Timeline: Decodable { let fps: Int32; let width: Int; let height: Int; let frames: [String] }

let args = CommandLine.arguments
let dir = URL(fileURLWithPath: args.count > 1 ? args[1] : "demo-output")
let audioURL = args.count > 2 ? URL(fileURLWithPath: args[2]) : nil
let tl = try JSONDecoder().decode(Timeline.self, from: Data(contentsOf: dir.appendingPathComponent("timeline.json")))
let videoOnly = dir.appendingPathComponent("video-only.mp4")
let finalURL = dir.appendingPathComponent("pact-payout-risk-demo.mp4")
try? FileManager.default.removeItem(at: videoOnly)
try? FileManager.default.removeItem(at: finalURL)

let writer = try AVAssetWriter(outputURL: videoOnly, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: tl.width,
  AVVideoHeightKey: tl.height,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: 10_000_000,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoMaxKeyFrameIntervalKey: 60,
  ],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB,
  kCVPixelBufferWidthKey as String: tl.width,
  kCVPixelBufferHeightKey as String: tl.height,
])
writer.add(input)
writer.startWriting()
writer.startSession(atSourceTime: .zero)

func loadImage(_ name: String) -> CGImage? {
  let url = dir.appendingPathComponent("frames").appendingPathComponent(name)
  guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
  return CGImageSourceCreateImageAtIndex(src, 0, nil)
}

let total = tl.frames.count
let fadeIn = Int(tl.fps) / 2          // 0.5 s
let fadeOut = Int(tl.fps) * 4 / 5     // 0.8 s
var cachedName = ""
var cachedImage: CGImage?
for (i, name) in tl.frames.enumerated() {
  if name != cachedName { cachedImage = loadImage(name); cachedName = name }
  while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.002) }
  var pb: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb)
  guard let buffer = pb else { fatalError("pixel buffer") }
  CVPixelBufferLockBaseAddress(buffer, [])
  let ctx = CGContext(
    data: CVPixelBufferGetBaseAddress(buffer), width: tl.width, height: tl.height, bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
  let rect = CGRect(x: 0, y: 0, width: tl.width, height: tl.height)
  ctx.setFillColor(CGColor(red: 0.027, green: 0.031, blue: 0.047, alpha: 1))
  ctx.fill(rect)
  if let img = cachedImage { ctx.draw(img, in: rect) }
  // Fade from and to black at the start and end.
  let fade = i < fadeIn ? 1 - Double(i) / Double(fadeIn)
    : i >= total - fadeOut ? Double(i - (total - fadeOut)) / Double(fadeOut) : 0
  if fade > 0 { ctx.setFillColor(CGColor(red: 0, green: 0, blue: 0, alpha: fade)); ctx.fill(rect) }
  CVPixelBufferUnlockBaseAddress(buffer, [])
  adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(i), timescale: tl.fps))
  if i % 600 == 0 { print("  frame \(i)/\(total)") }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { fatalError("writer failed: \(String(describing: writer.error))") }

// Mux narration audio if given; otherwise the video-only file is the result.
if let audioURL {
  let comp = AVMutableComposition()
  let video = AVURLAsset(url: videoOnly)
  let audio = AVURLAsset(url: audioURL)
  let vTrack = try await video.loadTracks(withMediaType: .video).first!
  let aTrack = try await audio.loadTracks(withMediaType: .audio).first!
  let vDur = try await video.load(.duration)
  let aDur = try await audio.load(.duration)
  let cv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try cv.insertTimeRange(CMTimeRange(start: .zero, duration: vDur), of: vTrack, at: .zero)
  let ca = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try ca.insertTimeRange(CMTimeRange(start: .zero, duration: CMTimeMinimum(vDur, aDur)), of: aTrack, at: .zero)
  let export = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetPassthrough)!
  export.outputURL = finalURL
  export.outputFileType = .mp4
  await export.export()
  guard export.status == .completed else { fatalError("export failed: \(String(describing: export.error))") }
  try? FileManager.default.removeItem(at: videoOnly)
} else {
  try FileManager.default.moveItem(at: videoOnly, to: finalURL)
}
print("wrote \(finalURL.path) (\(String(format: "%.1f", Double(total) / Double(tl.fps)))s)")
