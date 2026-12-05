import AppKit
import CoreGraphics
import Foundation
import QuartzCore

public struct SyncParticipantSnapshot: Equatable, Sendable {
    public let displayKey: String
    public let isPrimary: Bool
    public let isReady: Bool
    public let isPlaying: Bool
    public let isPaused: Bool
    public let durationSeconds: Double
    public let currentTimeSeconds: Double
    public let swapState: LoopSwapState
    public let lastDriftSeekTime: TimeInterval

    public init(
        displayKey: String,
        isPrimary: Bool,
        isReady: Bool,
        isPlaying: Bool,
        isPaused: Bool,
        durationSeconds: Double,
        currentTimeSeconds: Double,
        swapState: LoopSwapState,
        lastDriftSeekTime: TimeInterval = 0
    ) {
        self.displayKey = displayKey
        self.isPrimary = isPrimary
        self.isReady = isReady
        self.isPlaying = isPlaying
        self.isPaused = isPaused
        self.durationSeconds = durationSeconds
        self.currentTimeSeconds = currentTimeSeconds
        self.swapState = swapState
        self.lastDriftSeekTime = lastDriftSeekTime
    }
}

public struct SyncDriftCorrection: Equatable, Sendable {
    public let displayKey: String
    public let targetTimeSeconds: Double
    public let observedDriftSeconds: Double

    public init(displayKey: String, targetTimeSeconds: Double, observedDriftSeconds: Double) {
        self.displayKey = displayKey
        self.targetTimeSeconds = targetTimeSeconds
        self.observedDriftSeconds = observedDriftSeconds
    }
}

/// Coordinates multi-display desktop wallpaper playback using Zero-Copy Shared Decode Fan-Out:
/// displays playing the same canonical video path share a single dual-slot `SeamlessLoopEngine`,
/// fanning decoded IOSurfaces out to lightweight per-display `AVPlayerLayer` pairs inside each
/// `DesktopWallpaperWindow`.
@MainActor
public final class WallpaperCoordinator {
    public nonisolated static let syncTimerIntervalSeconds: TimeInterval = 0.8
    public nonisolated static let driftThresholdSeconds: Double = 0.35
    public nonisolated static let driftCooldownSeconds: TimeInterval = 5.0

    @MainActor
    private final class SharedEngineGroup {
        let canonicalVideoPath: String
        let engine: SeamlessLoopEngine
        var attachedDisplayKeys: Set<String> = []
        var lastDriftSeekMediaTime: TimeInterval = 0

        init(canonicalVideoPath: String, engine: SeamlessLoopEngine) {
            self.canonicalVideoPath = canonicalVideoPath
            self.engine = engine
        }
    }

    @MainActor
    private final class ManagedDisplayOutput {
        var display: DisplayInfo
        let canonicalVideoPath: String
        let window: DesktopWallpaperWindow?
        let offscreenLayer: CALayer?

        var containerLayer: CALayer {
            if let window {
                return window.containerLayer
            }
            return offscreenLayer!
        }

        init(
            display: DisplayInfo,
            canonicalVideoPath: String,
            window: DesktopWallpaperWindow?,
            offscreenLayer: CALayer?
        ) {
            self.display = display
            self.canonicalVideoPath = canonicalVideoPath
            self.window = window
            self.offscreenLayer = offscreenLayer
        }
    }

    public private(set) var config: AppConfig
    public private(set) var displays: [DisplayInfo]
    public private(set) var isUserPaused: Bool = false
    public private(set) var isReaperPaused: Bool = false
    public private(set) var isSessionLocked: Bool = false
    public private(set) var occludedDisplayKeys: Set<String> = []

    public var isGloballyPaused: Bool {
        isUserPaused || isReaperPaused || isSessionLocked
    }

    /// Number of active hardware-decode `SeamlessLoopEngine` instances (1 per unique active video path).
    public var activeEngineCount: Int {
        enginesByVideoPath.count
    }

    /// Number of active display outputs (`DesktopWallpaperWindow` / offscreen surfaces).
    public var activeWindowCount: Int {
        outputsByDisplayKey.count
    }

    public var activeDisplayKeys: [String] {
        displays.map(\.stableKey).filter { outputsByDisplayKey[$0] != nil }
    }

    private let useInjectedDisplays: Bool
    private let createDesktopWindows: Bool
    private var enginesByVideoPath: [String: SharedEngineGroup] = [:]
    private var outputsByDisplayKey: [String: ManagedDisplayOutput] = [:]
    private var syncTimer: Timer?

    public init(
        config: AppConfig = AppConfig(),
        displays: [DisplayInfo]? = nil,
        createDesktopWindows: Bool = true
    ) {
        var sanitized = config.cloned()
        sanitized.clampValues()
        self.config = sanitized
        self.useInjectedDisplays = (displays != nil)
        self.createDesktopWindows = createDesktopWindows
        self.displays = displays ?? DisplayManager.enumerateDisplays()
    }

    deinit {
        syncTimer?.invalidate()
    }

    // MARK: - Canonical Grouping & Pure Sync Drift Logic (Unit-Tested)

    public nonisolated static func canonicalVideoPath(_ rawPath: String) -> String {
        let trimmed = rawPath.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return "" }
        return URL(fileURLWithPath: trimmed).standardizedFileURL.path
    }

    /// Selects the authoritative reference display for Sync mode:
    /// primary playing > any playing > primary ready > any ready.
    public nonisolated static func selectReferenceDisplayKey(from participants: [SyncParticipantSnapshot]) -> String? {
        if let primaryPlaying = participants.first(where: { $0.isPrimary && $0.isReady && $0.isPlaying && !$0.isPaused }) {
            return primaryPlaying.displayKey
        }
        if let anyPlaying = participants.first(where: { $0.isReady && $0.isPlaying && !$0.isPaused }) {
            return anyPlaying.displayKey
        }
        if let primaryReady = participants.first(where: { $0.isPrimary && $0.isReady }) {
            return primaryReady.displayKey
        }
        return participants.first(where: { $0.isReady })?.displayKey
    }

    /// Evaluates which follower displays need a drift-correction seek in Sync mode,
    /// respecting circular loop distance, seam boundary guard, swap state, and per-display cooldown.
    public nonisolated static func evaluateSyncDriftCorrections(
        participants: [SyncParticipantSnapshot],
        now: TimeInterval,
        requestedCrossfadeMs: Int,
        requestedPrerollLeadMs: Int,
        driftThresholdSeconds: Double = WallpaperCoordinator.driftThresholdSeconds,
        driftCooldownSeconds: TimeInterval = WallpaperCoordinator.driftCooldownSeconds
    ) -> [SyncDriftCorrection] {
        guard participants.count >= 2,
              let refKey = selectReferenceDisplayKey(from: participants),
              let ref = participants.first(where: { $0.displayKey == refKey }) else {
            return []
        }

        guard ref.isReady,
              !ref.isPaused,
              ref.swapState == .idle,
              ref.durationSeconds >= SeamlessLoopEngine.minimumDualSlotDurationSeconds else {
            return []
        }

        let effFade = SeamlessLoopEngine.effectiveCrossfadeSeconds(
            duration: ref.durationSeconds,
            requestedCrossfadeMs: requestedCrossfadeMs
        )
        let effPreroll = SeamlessLoopEngine.effectivePrerollLeadSeconds(
            duration: ref.durationSeconds,
            effectiveFadeSeconds: effFade,
            requestedPrerollLeadMs: requestedPrerollLeadMs
        )
        let boundaryGuard = SeamlessLoopEngine.syncBoundaryGuardSeconds(
            effectiveFadeSeconds: effFade,
            effectivePrerollLeadSeconds: effPreroll
        )

        if SeamlessLoopEngine.isNearLoopBoundary(
            time: ref.currentTimeSeconds,
            duration: ref.durationSeconds,
            boundaryGuard: boundaryGuard
        ) {
            return []
        }

        var corrections: [SyncDriftCorrection] = []
        for follower in participants where follower.displayKey != ref.displayKey {
            guard follower.isReady,
                  !follower.isPaused,
                  follower.swapState == .idle,
                  abs(follower.durationSeconds - ref.durationSeconds) <= 0.5 else {
                continue
            }

            if SeamlessLoopEngine.isNearLoopBoundary(
                time: follower.currentTimeSeconds,
                duration: follower.durationSeconds,
                boundaryGuard: boundaryGuard
            ) {
                continue
            }

            if follower.lastDriftSeekTime > 0 && (now - follower.lastDriftSeekTime) < driftCooldownSeconds {
                continue
            }

            let drift = SeamlessLoopEngine.circularTimeDifference(
                t1: ref.currentTimeSeconds,
                t2: follower.currentTimeSeconds,
                duration: ref.durationSeconds
            )
            if drift >= driftThresholdSeconds {
                corrections.append(
                    SyncDriftCorrection(
                        displayKey: follower.displayKey,
                        targetTimeSeconds: ref.currentTimeSeconds,
                        observedDriftSeconds: drift
                    )
                )
            }
        }
        return corrections
    }

    // MARK: - Public Coordination API

    public func updateDisplays(_ newDisplays: [DisplayInfo], rebuild: Bool = true) {
        displays = newDisplays
        if rebuild {
            rebuildPlayers()
        }
    }

    public func applyConfig(_ newConfig: AppConfig) {
        var sanitized = newConfig.cloned()
        sanitized.clampValues()
        let singleEngineChanged = (config.singleEngine != sanitized.singleEngine)
        config = sanitized

        if singleEngineChanged && (!outputsByDisplayKey.isEmpty || !enginesByVideoPath.isEmpty) {
            rebuildPlayers()
            return
        }

        for group in enginesByVideoPath.values {
            group.engine.updateLoopParameters(
                crossfadeMs: config.loopCrossfadeMs,
                prerollLeadMs: config.prerollLeadMs
            )
        }
        updateSyncTimerState()
    }

    public func rebuildPlayers() {
        if !useInjectedDisplays {
            displays = DisplayManager.enumerateDisplays()
        }

        // Resolve desired (display, canonicalVideoPath) pairs for all effectively enabled displays.
        var desiredTargets: [String: (DisplayInfo, String)] = [:]
        var neededVideoPaths: Set<String> = []
        for display in displays {
            guard config.isMonitorEffectivelyEnabled(display) else { continue }
            let rawPath = config.effectiveVideoPath(for: display.stableKey)
            let canonical = Self.canonicalVideoPath(rawPath)
            guard !canonical.isEmpty, FileManager.default.fileExists(atPath: canonical) else { continue }
            desiredTargets[display.stableKey] = (display, canonical)
            neededVideoPaths.insert(canonical)
        }

        // 1. Detach and close outputs that are no longer desired, switched video paths,
        //    or whose shared engine's singleEngineMode no longer matches config.singleEngine.
        let existingDisplayKeys = Array(outputsByDisplayKey.keys)
        for key in existingDisplayKeys {
            guard let desired = desiredTargets[key],
                  let current = outputsByDisplayKey[key],
                  current.canonicalVideoPath == desired.1,
                  let group = enginesByVideoPath[current.canonicalVideoPath],
                  group.engine.singleEngineMode == config.singleEngine else {
                teardownOutput(forKey: key)
                continue
            }
        }

        // 2. Shut down shared engines that have no desired displays left or changed singleEngineMode.
        let existingPaths = Array(enginesByVideoPath.keys)
        for path in existingPaths {
            let modeMismatch = enginesByVideoPath[path]?.engine.singleEngineMode != config.singleEngine
            if !neededVideoPaths.contains(path) || modeMismatch {
                teardownEngine(forVideoPath: path)
            }
        }

        // 3. Create or update shared engines and attach every desired display output.
        for display in displays {
            guard let (_, canonicalPath) = desiredTargets[display.stableKey] else { continue }
            let group = obtainOrCreateSharedEngine(forVideoPath: canonicalPath)
            let isOccluded = occludedDisplayKeys.contains(display.stableKey)

            if let existingOutput = outputsByDisplayKey[display.stableKey] {
                existingOutput.display = display
                existingOutput.window?.updateFrame(for: display)
                let bounds = CGRect(origin: .zero, size: display.cocoaFrame.size)
                existingOutput.offscreenLayer?.frame = bounds
                group.engine.updateOutputBounds(id: display.stableKey, bounds: bounds)
                group.engine.setOutputOccluded(id: display.stableKey, occluded: isOccluded)
            } else {
                createAndAttachOutput(for: display, group: group, occluded: isOccluded)
            }
        }

        // 4. Synchronize global pause & loop parameters on all surviving shared engines.
        for group in enginesByVideoPath.values {
            group.engine.updateLoopParameters(
                crossfadeMs: config.loopCrossfadeMs,
                prerollLeadMs: config.prerollLeadMs
            )
            group.engine.setPaused(isGloballyPaused)
        }

        updateSyncTimerState()
    }

    public func resyncAll() {
        guard config.mode == .sync else { return }
        if enginesByVideoPath.count == 1, let shared = enginesByVideoPath.values.first {
            // All displays already share 1 hardware clock & decoder; re-align output layer states.
            shared.engine.syncAllOutputsVisualState()
            return
        }
        guard enginesByVideoPath.count >= 2 else { return }
        let snapshots = buildEngineSyncSnapshots()
        guard let refKey = Self.selectReferenceDisplayKey(from: snapshots),
              let refGroup = enginesByVideoPath[refKey] else {
            return
        }

        let targetTime = refGroup.engine.telemetry.currentTimeSeconds
        let nowMedia = CACurrentMediaTime()
        for (path, group) in enginesByVideoPath where path != refKey {
            group.lastDriftSeekMediaTime = nowMedia
            group.engine.seek(to: targetTime)
        }
    }

    public func setUserPaused(_ paused: Bool) {
        isUserPaused = paused
        applyGlobalPauseStateToAllEngines()
    }

    public func setAutoPauseState(
        reaperPaused: Bool,
        sessionLocked: Bool,
        occludedKeys: Set<String>
    ) {
        isReaperPaused = reaperPaused
        isSessionLocked = sessionLocked
        occludedDisplayKeys = occludedKeys

        // Update per-display occlusion on each shared engine first so unoccluding rebinds layers
        // before/as the shared decoder resumes.
        for (displayKey, output) in outputsByDisplayKey {
            if let group = enginesByVideoPath[output.canonicalVideoPath] {
                group.engine.setOutputOccluded(
                    id: displayKey,
                    occluded: occludedKeys.contains(displayKey)
                )
            }
        }

        applyGlobalPauseStateToAllEngines()
    }

    public func remountDesktopWindows() {
        if !useInjectedDisplays {
            displays = DisplayManager.enumerateDisplays()
        }
        let byKey = Dictionary(
            displays.map { ($0.stableKey, $0) },
            uniquingKeysWith: { first, _ in first }
        )
        for (key, output) in outputsByDisplayKey {
            if let fresh = byKey[key] {
                output.display = fresh
                output.window?.remount(to: fresh)
                let bounds = CGRect(origin: .zero, size: fresh.cocoaFrame.size)
                output.offscreenLayer?.frame = bounds
                enginesByVideoPath[output.canonicalVideoPath]?.engine.updateOutputBounds(id: key, bounds: bounds)
            } else {
                output.window?.showOnDesktop()
            }
        }
    }

    public func statusSummary() -> String {
        let totalWindows = outputsByDisplayKey.count
        if totalWindows == 0 {
            let trimmed = config.syncVideoPath.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.isEmpty {
                return "状态：未选择壁纸视频"
            }
            return "状态：当前无启用播放屏幕"
        }

        if isSessionLocked {
            return "状态：已暂停（锁屏/休眠）"
        }
        if isUserPaused {
            return "状态：已手动暂停"
        }
        if isReaperPaused {
            return "状态：已暂停（REAPER 运行中）"
        }

        let occludedCount = outputsByDisplayKey.keys.filter { occludedDisplayKeys.contains($0) }.count
        let playingCount = totalWindows - occludedCount
        if playingCount == 0 {
            return "状态：已暂停（全屏/窗口遮挡）"
        }

        let engineCount = enginesByVideoPath.count
        if config.singleEngine {
            let hasDirectRing = enginesByVideoPath.values.contains { $0.engine.isDirectRingBufferActive }
            let powerLabel = hasDirectRing ? "极限省电直通" : "极限省电"
            if occludedCount > 0 {
                return "运行中 · \(playingCount)/\(totalWindows) 屏（\(powerLabel) · \(engineCount)路硬解，\(occludedCount) 屏遮挡暂停）"
            }
            return "运行中 · \(playingCount)/\(totalWindows) 屏（\(powerLabel) · \(engineCount)路硬解）"
        }

        let modeLabel = (config.mode == .sync) ? "同步" : "独立"
        let decodeLabel: String
        if engineCount < totalWindows {
            decodeLabel = "\(engineCount)路共享硬解"
        } else {
            decodeLabel = "\(engineCount)路硬解"
        }

        if occludedCount > 0 {
            return "运行中 · \(playingCount)/\(totalWindows) 屏（\(modeLabel) · \(decodeLabel)，\(occludedCount) 屏遮挡暂停）"
        }
        return "运行中 · \(playingCount)/\(totalWindows) 屏（\(modeLabel) · \(decodeLabel)）"
    }

    public func telemetryByDisplayKey() -> [String: LoopTelemetry] {
        var result: [String: LoopTelemetry] = [:]
        for (key, output) in outputsByDisplayKey {
            guard let group = enginesByVideoPath[output.canonicalVideoPath] else { continue }
            var tel = group.engine.telemetry
            let displayPaused = isGloballyPaused || occludedDisplayKeys.contains(key)
            tel.isPaused = displayPaused
            if displayPaused {
                tel.isPlaying = false
            }
            result[key] = tel
        }
        return result
    }

    public func sharedEngine(forDisplayKey displayKey: String) -> SeamlessLoopEngine? {
        guard let output = outputsByDisplayKey[displayKey] else { return nil }
        return enginesByVideoPath[output.canonicalVideoPath]?.engine
    }

    public func shutdown() {
        stopSyncTimer()
        let keys = Array(outputsByDisplayKey.keys)
        for key in keys {
            teardownOutput(forKey: key)
        }
        let paths = Array(enginesByVideoPath.keys)
        for path in paths {
            teardownEngine(forVideoPath: path)
        }
    }

    // MARK: - Internal Helpers

    private func obtainOrCreateSharedEngine(forVideoPath canonicalPath: String) -> SharedEngineGroup {
        if let existing = enginesByVideoPath[canonicalPath] {
            return existing
        }
        let engine = SeamlessLoopEngine(
            hostLayer: nil,
            loopCrossfadeMs: config.loopCrossfadeMs,
            prerollLeadMs: config.prerollLeadMs,
            singleEngineMode: config.singleEngine,
            preferDirectRingBuffer: true
        )
        engine.setPaused(isGloballyPaused)
        engine.load(url: URL(fileURLWithPath: canonicalPath))

        let group = SharedEngineGroup(canonicalVideoPath: canonicalPath, engine: engine)
        enginesByVideoPath[canonicalPath] = group
        return group
    }

    private func createAndAttachOutput(
        for display: DisplayInfo,
        group: SharedEngineGroup,
        occluded: Bool
    ) {
        let displayKey = display.stableKey
        let bounds = CGRect(origin: .zero, size: display.cocoaFrame.size)
        let window: DesktopWallpaperWindow?
        let offscreenLayer: CALayer?

        if createDesktopWindows {
            let desktopWindow = DesktopWallpaperWindow(display: display, isDesktopLevel: true)
            let engine = group.engine
            desktopWindow.onBoundsChange = { [weak engine] newBounds in
                engine?.updateOutputBounds(id: displayKey, bounds: newBounds)
            }
            desktopWindow.showOnDesktop()
            window = desktopWindow
            offscreenLayer = nil
        } else {
            let layer = CALayer()
            layer.frame = bounds
            window = nil
            offscreenLayer = layer
        }

        let output = ManagedDisplayOutput(
            display: display,
            canonicalVideoPath: group.canonicalVideoPath,
            window: window,
            offscreenLayer: offscreenLayer
        )
        outputsByDisplayKey[displayKey] = output
        group.attachedDisplayKeys.insert(displayKey)
        group.engine.attachOutput(id: displayKey, to: output.containerLayer, occluded: occluded)
    }

    private func teardownOutput(forKey key: String) {
        guard let output = outputsByDisplayKey.removeValue(forKey: key) else { return }
        if let group = enginesByVideoPath[output.canonicalVideoPath] {
            group.engine.detachOutput(id: key)
            group.attachedDisplayKeys.remove(key)
        }
        output.window?.closeAndDetach()
    }

    private func teardownEngine(forVideoPath path: String) {
        guard let group = enginesByVideoPath.removeValue(forKey: path) else { return }
        group.engine.shutdown()
    }

    private func applyGlobalPauseStateToAllEngines() {
        for group in enginesByVideoPath.values {
            group.engine.setPaused(isGloballyPaused)
        }
    }

    private func buildEngineSyncSnapshots() -> [SyncParticipantSnapshot] {
        let primaryKey = displays.first(where: \.isPrimary)?.stableKey
        return enginesByVideoPath.map { path, group in
            let tel = group.engine.telemetry
            let hasPrimary = primaryKey.map { group.attachedDisplayKeys.contains($0) } ?? false
            return SyncParticipantSnapshot(
                displayKey: path,
                isPrimary: hasPrimary,
                isReady: tel.durationSeconds > 0,
                isPlaying: tel.isPlaying,
                isPaused: tel.isPaused,
                durationSeconds: tel.durationSeconds,
                currentTimeSeconds: tel.currentTimeSeconds,
                swapState: tel.swapState,
                lastDriftSeekTime: group.lastDriftSeekMediaTime
            )
        }
    }

    private func runSyncDriftCalibration() {
        guard config.mode == .sync, !isGloballyPaused, enginesByVideoPath.count >= 2 else { return }
        let snapshots = buildEngineSyncSnapshots()
        let nowMedia = CACurrentMediaTime()
        let corrections = Self.evaluateSyncDriftCorrections(
            participants: snapshots,
            now: nowMedia,
            requestedCrossfadeMs: config.loopCrossfadeMs,
            requestedPrerollLeadMs: config.prerollLeadMs
        )
        for correction in corrections {
            guard let group = enginesByVideoPath[correction.displayKey] else { continue }
            group.lastDriftSeekMediaTime = nowMedia
            group.engine.seek(to: correction.targetTimeSeconds)
        }
    }

    private func updateSyncTimerState() {
        // When all Sync displays share 1 engine, hardware-clock fan-out guarantees 0-frame drift
        // with zero periodic timer wakeups. Only enable drift timer if >= 2 engines coexist in Sync.
        let shouldRun = (config.mode == .sync && enginesByVideoPath.count >= 2)
        if shouldRun {
            guard syncTimer == nil else { return }
            let timer = Timer(timeInterval: Self.syncTimerIntervalSeconds, repeats: true) { [weak self] _ in
                Task { @MainActor [weak self] in
                    self?.runSyncDriftCalibration()
                }
            }
            timer.tolerance = 0.05
            RunLoop.main.add(timer, forMode: .common)
            syncTimer = timer
        } else {
            stopSyncTimer()
        }
    }

    private func stopSyncTimer() {
        syncTimer?.invalidate()
        syncTimer = nil
    }
}
