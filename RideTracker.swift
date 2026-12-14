import Foundation
import UIKit
import CoreLocation
import Capacitor

@objc(PunRideViewController)
class PunRideViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(PunRideTrackerPlugin())
    }
}

@objc(PunRideTrackerPlugin)
public class PunRideTrackerPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "PunRideTrackerPlugin"
    public let jsName = "RideTracker"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise)
    ]
    private lazy var manager: CLLocationManager = {
        let m = CLLocationManager()
        m.delegate = self
        m.desiredAccuracy = kCLLocationAccuracyBest
        m.activityType = .fitness
        m.distanceFilter = kCLDistanceFilterNone
        m.pausesLocationUpdatesAutomatically = false
        return m
    }()
    private var active = false
    private var pending: CAPPluginCall?
    private var bib = "", riderName = "", message = "Stopped"
    private var endpoint: URL?
    private var latest: CLLocation?
    private var lastSuccess: Double = 0
    private var lastAttempt = Date.distantPast
    private var task: URLSessionDataTask?
    private var generation = 0
    private let iso = ISO8601DateFormatter()

    @objc public func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard !self.active && self.pending == nil else { call.reject("Tracking already active or starting"); return }
            let b = (call.getString("bib") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            let n = (call.getString("name") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            guard !b.isEmpty, b.count <= 60, !n.isEmpty, n.count <= 150,
                  let u = URL(string: call.getString("url") ?? ""), u.scheme == "https", u.host == "script.google.com", u.path.hasSuffix("/exec") else {
                call.reject("Invalid BIB, name or Apps Script URL"); return
            }
            self.bib = b; self.riderName = n; self.endpoint = u
            self.pending = call
            self.checkAuthorization()
        }
    }
    private func checkAuthorization() {
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization()
        case .authorizedAlways, .authorizedWhenInUse:
            guard let call = pending else { return }
            pending = nil
            generation += 1; latest = nil; lastSuccess = 0; lastAttempt = .distantPast
            active = true; message = "Waiting for GPS"
            manager.allowsBackgroundLocationUpdates = true
            manager.showsBackgroundLocationIndicator = true
            manager.startUpdatingLocation()
            call.resolve()
        case .restricted, .denied:
            pending?.reject("Allow location access in iPhone Settings and try again")
            pending = nil
            if active { stopInternal("Location permission revoked") }
        @unknown default:
            pending?.reject("Unknown location authorization"); pending = nil
        }
    }
    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if pending != nil || active { checkAuthorization() }
    }
    @objc public func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.pending?.reject("Tracking cancelled"); self.pending = nil
            self.stopInternal("GPS sharing stopped"); call.resolve()
        }
    }
    private func stopInternal(_ reason: String) {
        generation += 1; active = false; task?.cancel(); task = nil
        manager.stopUpdatingLocation(); manager.allowsBackgroundLocationUpdates = false
        latest = nil; endpoint = nil; message = reason
    }
    @objc public func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var result: [String: Any] = ["active": self.active, "bib": self.bib, "name": self.riderName, "message": self.message, "lastSuccess": self.lastSuccess]
            if let l = self.latest {
                let coords: [String: Any] = ["latitude": l.coordinate.latitude, "longitude": l.coordinate.longitude, "speed": max(0,l.speed), "accuracy": l.horizontalAccuracy, "heading": l.course >= 0 ? l.course as Any : NSNull(), "altitude": l.verticalAccuracy >= 0 ? l.altitude as Any : NSNull()]
                result["fix"] = ["coords": coords, "timestamp": l.timestamp.timeIntervalSince1970 * 1000] as [String: Any]
            }
            call.resolve(result)
        }
    }
    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard active, let l = locations.last, l.horizontalAccuracy >= 0, CLLocationCoordinate2DIsValid(l.coordinate), abs(l.timestamp.timeIntervalSinceNow) < 60, latest.map({l.timestamp > $0.timestamp}) ?? true else { return }
        latest = l
        guard task == nil, Date().timeIntervalSince(lastAttempt) >= 15, let endpoint = endpoint else { return }
        lastAttempt = Date()
        let payload: [String: Any] = ["bib": bib, "name": riderName, "lat": l.coordinate.latitude, "lng": l.coordinate.longitude, "speed": max(0,l.speed)*3.6, "accuracy": l.horizontalAccuracy, "timestamp": iso.string(from: l.timestamp)]
        guard let body = try? JSONSerialization.data(withJSONObject: payload) else { message = "Invalid GPS payload"; return }
        var request = URLRequest(url: endpoint, timeoutInterval: 12)
        request.httpMethod = "POST"; request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let g = generation
        message = "Sending GPS"
        let t = URLSession.shared.dataTask(with: request) { [weak self] data, response, error in
            DispatchQueue.main.async {
                guard let self = self, self.generation == g, self.active else { return }
                self.task = nil
                if error == nil, let r = response as? HTTPURLResponse, (200..<300).contains(r.statusCode), let d = data,
                   let json = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any], json["status"] as? String == "success" {
                    self.lastSuccess = Date().timeIntervalSince1970 * 1000; self.message = "GPS update confirmed"
                } else { self.message = "Server not confirmed; retry on next fresh fix" }
            }
        }
        task = t; t.resume()
    }
    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if active { message = "GPS unavailable: " + error.localizedDescription }
    }
}
