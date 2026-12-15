// Finds scene boundaries in the narration audio (the pauses between
// paragraphs) and writes demo-output/durations.json, so the recorder times
// each scene to the real voice-over.
//
//   swift scripts/demo/align.swift narration.mp3 [demo-output]
import AVFoundation
import Foundation

let args = CommandLine.arguments
guard args.count > 1 else { fatalError("usage: align.swift narration.mp3 [outDir]") }
let audioURL = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args.count > 2 ? args[2] : "demo-output")
let scenesURL = URL(fileURLWithPath: "docs/demo/scenes.json")
struct Scene: Decodable { let id: String }
let scenes = try JSONDecoder().decode([Scene].self, from: Data(contentsOf: scenesURL))

// Decode to mono 16-bit PCM and measure loudness in 20 ms windows.
let asset = AVURLAsset(url: audioURL)
let track = try await asset.loadTracks(withMediaType: .audio).first!
let reader = try AVAssetReader(asset: asset)
let rate = 16_000.0
let output = AVAssetReaderTrackOutput(track: track, outputSettings: [
  AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: rate, AVNumberOfChannelsKey: 1,
  AVLinearPCMBitDepthKey: 16, AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false,
])
reader.add(output)
reader.startReading()
var samples: [Int16] = []
while let buf = output.copyNextSampleBuffer(), let block = CMSampleBufferGetDataBuffer(buf) {
  let len = CMBlockBufferGetDataLength(block)
  var chunk = [Int16](repeating: 0, count: len / 2)
  _ = chunk.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: len, destination: $0.baseAddress!) }
  samples += chunk
}
let win = Int(rate * 0.02)
var rms: [Double] = []
var i = 0
while i + win <= samples.count {
  var s = 0.0
  for j in i..<(i + win) { let v = Double(samples[j]) / 32768; s += v * v }
  rms.append((s / Double(win)).squareRoot())
  i += win
}
let total = Double(rms.count) * 0.02
let threshold = max(0.004, (rms.sorted()[rms.count / 2]) * 0.12)

// Silent runs, ignoring leading and trailing silence.
var gaps: [(start: Double, end: Double)] = []
var runStart: Int? = nil
for (k, v) in rms.enumerated() {
  if v < threshold { runStart = runStart ?? k } else if let s = runStart {
    if s > 0 { gaps.append((Double(s) * 0.02, Double(k) * 0.02)) }
    runStart = nil
  }
}
// The N-1 longest pauses are the scene boundaries.
let needed = scenes.count - 1
let cuts = gaps.sorted { ($0.end - $0.start) > ($1.end - $1.start) }.prefix(needed)
  .sorted { $0.start < $1.start }.map { ($0.start + $0.end) / 2 }
guard cuts.count == needed else { fatalError("found \(cuts.count) pauses, expected \(needed)") }
let bounds = [0.0] + cuts + [total]
var durations: [String: Double] = [:]
extension Double { func rounded(toPlaces p: Int) -> Double { let m = pow(10, Double(p)); return (self * m).rounded() / m } }
for (n, scene) in scenes.enumerated() { durations[scene.id] = (bounds[n + 1] - bounds[n]).rounded(toPlaces: 2) }
try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
let json = try JSONSerialization.data(withJSONObject: durations, options: [.prettyPrinted, .sortedKeys])
try json.write(to: outDir.appendingPathComponent("durations.json"))
print(String(format: "audio %.1fs; scene lengths:", total))
for s in scenes { print("  \(s.id): \(durations[s.id]!)s") }
