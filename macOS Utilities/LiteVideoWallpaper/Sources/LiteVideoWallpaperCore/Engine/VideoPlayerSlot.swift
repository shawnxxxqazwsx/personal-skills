import AVFoundation
import CoreGraphics
import Foundation
import QuartzCore

/// Pure hardware-decoded video playback slot (`AVPlayer`), decoupled from display output layers
/// so multiple `AVPlayerLayer` surfaces across displays can share one decoded IOSurface zero-copy.
///
/// Designed for zero CoreAudio wakeups: all `.audio` tracks are explicitly disabled on every
/// `AVPlayerItem` before playback or preroll, in addition to `isMuted = true` and `volume = 0`.
@MainActor
public final class VideoPlayerSlot {
    public let slotName: String
    public let player: AVPlayer

    public private(set) var currentURL: URL?
    public private(set) var loadGeneration: Int = 0
    public private(set) var seekToken: Int = 0
    public private(set) var isReadyToPlay: Bool = false
    public private(set) var isArmedAtZero: Bool = false
    public private(set) var isSeekPending: Bool = false
    public private(set) var seekStartMediaTime: TimeInterval = 0
    public private(set) var isPrerollPending: Bool = false
    public private(set) var isPrerolled: Bool = false
    public private(set) var loadFailed: Bool = false
    public private(set) var durationSeconds: Double = 0
    public private(set) var videoSize: CGSize = .zero
    public private(set) var audioTracksDisabledCount: Int = 0
    public private(set) var isAudioDisabledVerified: Bool = true

    private var statusObservation: NSKeyValueObservation?
    private var endObserver: NSObjectProtocol?
    private var failedToEndObserver: NSObjectProtocol?

    public init(slotName: String) {
        self.slotName = slotName
        self.player = AVPlayer()
        configurePlayerForSilentWallpaper()
    }

    deinit {
        statusObservation?.invalidate()
        if let endObserver {
            NotificationCenter.default.removeObserver(endObserver)
        }
        if let failedToEndObserver {
            NotificationCenter.default.removeObserver(failedToEndObserver)
        }
    }

    /// Creates a lightweight `AVPlayerLayer` configured for Cover/Fill desktop rendering
    /// with implicit CoreAnimation actions disabled for deterministic atomic swaps.
    public static func makeOutputLayer(boundTo player: AVPlayer?) -> AVPlayerLayer {
        let layer = AVPlayerLayer()
        layer.player = player
        layer.videoGravity = .resizeAspectFill
        layer.backgroundColor = CGColor(red: 0, green: 0, blue: 0, alpha: 1)
        layer.masksToBounds = true
        layer.actions = [
            "bounds": NSNull(),
            "position": NSNull(),
            "opacity": NSNull(),
            "zPosition": NSNull(),
            "hidden": NSNull()
        ]
        return layer
    }

    private func configurePlayerForSilentWallpaper() {
        player.isMuted = true
        player.volume = 0.0
        player.actionAtItemEnd = .none
        player.automaticallyWaitsToMinimizeStalling = false
        player.allowsExternalPlayback = false
        player.preventsDisplaySleepDuringVideoPlayback = false
    }

    public func load(
        url: URL,
        generation: Int,
        onReady: @escaping @MainActor (Double, CGSize) -> Void,
        onEnded: @escaping @MainActor () -> Void,
        onFailed: @escaping @MainActor (Error?) -> Void
    ) {
        clearObservers()
        player.cancelPendingPrerolls()
        player.pause()

        self.loadGeneration = generation
        self.seekToken += 1
        self.currentURL = url
        self.isReadyToPlay = false
        self.isArmedAtZero = false
        self.isSeekPending = false
        self.seekStartMediaTime = 0
        self.isPrerollPending = false
        self.isPrerolled = false
        self.loadFailed = false
        self.durationSeconds = 0
        self.videoSize = .zero
        self.audioTracksDisabledCount = 0
        self.isAudioDisabledVerified = false

        configurePlayerForSilentWallpaper()

        let asset = AVURLAsset(
            url: url,
            options: [AVURLAssetPreferPreciseDurationAndTimingKey: true]
        )
        let item = AVPlayerItem(
            asset: asset,
            automaticallyLoadedAssetKeys: ["duration", "tracks", "playable"]
        )
        item.preferredForwardBufferDuration = 1.0
        item.canUseNetworkResourcesForLiveStreamingWhilePaused = false

        // Disable any audio tracks already attached before the item enters the player.
        disableAudioTracks(on: item)

        statusObservation = item.observe(\.status, options: [.initial, .new]) { [weak self] observedItem, _ in
            let status = observedItem.status
            let itemError = observedItem.error
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation else { return }
                switch status {
                case .readyToPlay:
                    guard !self.isReadyToPlay else { return }
                    self.disableAudioTracks(on: observedItem)
                    let rawDuration = CMTimeGetSeconds(observedItem.duration)
                    self.durationSeconds = (rawDuration.isFinite && rawDuration > 0) ? rawDuration : 0
                    let presentation = observedItem.presentationSize
                    if presentation.width > 0 && presentation.height > 0 {
                        self.videoSize = presentation
                    }
                    self.isReadyToPlay = true
                    self.loadFailed = false

                    // Backfill videoSize asynchronously from video track if presentationSize is still zero.
                    if self.videoSize == .zero,
                       let videoTrack = observedItem.tracks.first(where: { $0.assetTrack?.mediaType == .video })?.assetTrack {
                        Task { @MainActor [weak self] in
                            guard let self, self.loadGeneration == generation else { return }
                            if let (naturalSize, transform) = try? await videoTrack.load(.naturalSize, .preferredTransform) {
                                let transformed = naturalSize.applying(transform)
                                let resolved = CGSize(width: abs(transformed.width), height: abs(transformed.height))
                                if resolved.width > 0 && resolved.height > 0 {
                                    self.videoSize = resolved
                                }
                            }
                        }
                    }

                    onReady(self.durationSeconds, self.videoSize)

                case .failed:
                    guard !self.loadFailed else { return }
                    self.loadFailed = true
                    self.isReadyToPlay = false
                    onFailed(itemError)

                case .unknown:
                    break

                @unknown default:
                    break
                }
            }
        }

        endObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] _ in
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation else { return }
                onEnded()
            }
        }

        failedToEndObserver = NotificationCenter.default.addObserver(
            forName: .AVPlayerItemFailedToPlayToEndTime,
            object: item,
            queue: .main
        ) { [weak self] note in
            let err = note.userInfo?[AVPlayerItemFailedToPlayToEndTimeErrorKey] as? Error
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation else { return }
                onFailed(err)
            }
        }

        player.replaceCurrentItem(with: item)
    }

    /// Explicitly disables every `.audio` track on `item` and returns `(disabledCount, verified)`.
    /// Shared by both dual-slot `VideoPlayerSlot` and single-engine `AVQueuePlayer`/`AVPlayerLooper`.
    @discardableResult
    public static func disableAudioTracksStatic(on item: AVPlayerItem) -> (disabledCount: Int, verified: Bool) {
        var disabledCount = 0
        for track in item.tracks {
            if track.assetTrack?.mediaType == .audio {
                if track.isEnabled {
                    track.isEnabled = false
                }
                disabledCount += 1
            }
        }
        let verified = item.tracks.allSatisfy { track in
            track.assetTrack?.mediaType != .audio || !track.isEnabled
        }
        return (disabledCount, verified)
    }

    /// Explicitly disables every `.audio` track on `item` to guarantee zero CoreAudio / AudioHAL wakeup.
    public func disableAudioTracks(on item: AVPlayerItem) {
        let result = Self.disableAudioTracksStatic(on: item)
        audioTracksDisabledCount = result.disabledCount
        isAudioDisabledVerified = result.verified
    }

    /// Pauses the slot and seeks accurately to `0.0s` so it is parked at frame 0 ready for preroll.
    public func armAtZero(generation: Int, completion: (@MainActor (Bool) -> Void)? = nil) {
        guard self.loadGeneration == generation else { return }
        seekToken += 1
        let token = seekToken
        player.cancelPendingPrerolls()
        player.pause()
        isPrerollPending = false
        isPrerolled = false
        isArmedAtZero = false
        isSeekPending = true
        seekStartMediaTime = CACurrentMediaTime()

        player.seek(to: .zero, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] finished in
            Task { @MainActor [weak self] in
                guard let self,
                      self.loadGeneration == generation,
                      self.seekToken == token else {
                    return
                }
                self.isSeekPending = false
                if finished {
                    self.player.pause()
                    self.isArmedAtZero = true
                }
                completion?(finished)
            }
        }
    }

    /// Fallback guard matching Windows `CheckBackSeekFallback`: if seek-to-zero stalls >= `timeoutMs`,
    /// force-mark the slot armed at zero and invalidate the stale in-flight seek token so it cannot
    /// later pause a newly promoted front slot.
    @discardableResult
    public func checkSeekFallback(timeoutMs: Double = 400.0) -> Bool {
        guard isSeekPending else { return false }
        let elapsedMs = (CACurrentMediaTime() - seekStartMediaTime) * 1000.0
        if elapsedMs >= timeoutMs {
            seekToken += 1
            isSeekPending = false
            player.pause()
            isArmedAtZero = true
            return true
        }
        return false
    }

    /// Pre-decodes opening frames into VideoToolbox / IOSurface while the slot sits unhidden beneath
    /// the active front layer (`zPosition = 0`, `rate == 0`).
    public func prerollForPlayback(generation: Int, completion: @escaping @MainActor (Bool) -> Void) {
        guard self.loadGeneration == generation,
              isReadyToPlay,
              !loadFailed,
              player.status == .readyToPlay,
              let item = player.currentItem,
              item.status == .readyToPlay else {
            completion(false)
            return
        }

        disableAudioTracks(on: item)
        player.isMuted = true
        player.volume = 0.0

        // AVPlayer.preroll(atRate:) requires player.rate == 0.
        if player.rate != 0 {
            player.pause()
        }
        player.cancelPendingPrerolls()

        isPrerollPending = true
        isPrerolled = false

        player.preroll(atRate: 1.0) { [weak self] finished in
            Task { @MainActor [weak self] in
                guard let self, self.loadGeneration == generation else { return }
                self.isPrerollPending = false
                self.isPrerolled = finished
                completion(finished)
            }
        }
    }

    /// Starts hardware playback immediately at 1.0x without waiting for stall-minimization buffering.
    public func startImmediately() {
        // Invalidate any stale in-flight armAtZero seek so its completion can never pause playback.
        seekToken += 1
        isSeekPending = false
        if let item = player.currentItem {
            disableAudioTracks(on: item)
        }
        player.isMuted = true
        player.volume = 0.0
        if isPrerollPending {
            player.cancelPendingPrerolls()
            isPrerollPending = false
        }
        isArmedAtZero = false
        player.playImmediately(atRate: 1.0)
    }

    public func pause() {
        player.cancelPendingPrerolls()
        isPrerollPending = false
        player.pause()
    }

    public func seek(
        to seconds: Double,
        generation: Int,
        completion: (@MainActor (Bool) -> Void)? = nil
    ) {
        guard self.loadGeneration == generation else { return }
        seekToken += 1
        let token = seekToken
        isSeekPending = false
        let clamped = max(0.0, seconds.isFinite ? seconds : 0.0)
        player.cancelPendingPrerolls()
        isPrerollPending = false
        isPrerolled = false
        let target = CMTime(seconds: clamped, preferredTimescale: 600)
        player.seek(to: target, toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] finished in
            Task { @MainActor [weak self] in
                guard let self,
                      self.loadGeneration == generation,
                      self.seekToken == token else {
                    return
                }
                completion?(finished)
            }
        }
    }

    public func currentTimeSeconds() -> Double {
        let t = CMTimeGetSeconds(player.currentTime())
        return (t.isFinite && t >= 0) ? t : 0.0
    }

    public var isCurrentlyPlaying: Bool {
        player.rate > 0.01
    }

    public func teardown() {
        loadGeneration += 1
        seekToken += 1
        clearObservers()
        player.cancelPendingPrerolls()
        player.pause()
        player.replaceCurrentItem(with: nil)
        isReadyToPlay = false
        isArmedAtZero = false
        isSeekPending = false
        isPrerollPending = false
        isPrerolled = false
        loadFailed = false
        durationSeconds = 0
        videoSize = .zero
        currentURL = nil
    }

    private func clearObservers() {
        statusObservation?.invalidate()
        statusObservation = nil
        if let endObserver {
            NotificationCenter.default.removeObserver(endObserver)
            self.endObserver = nil
        }
        if let failedToEndObserver {
            NotificationCenter.default.removeObserver(failedToEndObserver)
            self.failedToEndObserver = nil
        }
    }
}
