// Runs Apple Object Capture (RealityKit PhotogrammetrySession) on a folder of video frames.
// Usage: objcap <frames-dir> <output .usdz path or directory for OBJ> <preview|reduced|medium|full|raw>
import Foundation
import RealityKit

let args = CommandLine.arguments
guard args.count >= 4 else {
    print("usage: objcap <frames-dir> <output.usdz | out-dir/> <preview|reduced|medium|full|raw>")
    exit(2)
}
let input = URL(fileURLWithPath: args[1], isDirectory: true)
let output = URL(fileURLWithPath: args[2])
let detailMap: [String: PhotogrammetrySession.Request.Detail] = [
    "preview": .preview, "reduced": .reduced, "medium": .medium, "full": .full, "raw": .raw,
]
guard let detail = detailMap[args[3]] else { print("bad detail"); exit(2) }

var config = PhotogrammetrySession.Configuration()
config.sampleOrdering = .sequential      // consecutive video frames
config.featureSensitivity = .high        // water and foliage give weak features
config.isObjectMaskingEnabled = false    // a scene, not an object on a turntable

let session: PhotogrammetrySession
do { session = try PhotogrammetrySession(input: input, configuration: config) }
catch { print("session error: \(error)"); exit(1) }

let start = Date()
let task = Task {
    do {
        for try await out in session.outputs {
            switch out {
            case .requestProgress(_, let f):
                print(String(format: "progress %.1f%%  (%.0fs)", f * 100, Date().timeIntervalSince(start)))
                fflush(stdout)
            case .requestComplete(_, let result):
                print("complete: \(result)")
            case .requestError(_, let err):
                print("request error: \(err)"); exit(1)
            case .processingComplete:
                print(String(format: "done in %.0fs", Date().timeIntervalSince(start))); exit(0)
            case .inputComplete:
                print("input complete")
            case .invalidSample(let id, let reason):
                print("invalid sample \(id): \(reason)")
            case .skippedSample(let id):
                print("skipped sample \(id)")
            case .automaticDownsampling:
                print("automatic downsampling applied")
            case .processingCancelled:
                print("cancelled"); exit(1)
            default:
                break
            }
        }
    } catch { print("output error: \(error)"); exit(1) }
}
do { try session.process(requests: [.modelFile(url: output, detail: detail)]) }
catch { print("process error: \(error)"); exit(1) }
RunLoop.main.run()
