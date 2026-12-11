import Foundation
import ActivityKit
import FirebaseCore
import FirebaseMessaging

enum LAToken {
    static func start() {
        if #available(iOS 17.2, *) {
            Task {
                for await data in Activity<CodeAttributes>.pushToStartTokenUpdates {
                    let tok = data.map { String(format: "%02x", $0) }.joined()
                    UserDefaults.standard.set(tok, forKey: "lp_la")
                    UserDefaults.standard.set(false, forKey: "lp_la_sent")
                    send()
                }
            }
        }
    }
    static func send() {
        guard let la = UserDefaults.standard.string(forKey: "lp_la"), FirebaseApp.app() != nil else { return }
        Messaging.messaging().token { fcm, _ in
            guard let fcm = fcm else { return }
            let key = "lp_la_sent_" + String(fcm.suffix(12)) + String(la.suffix(12))
            if UserDefaults.standard.bool(forKey: key) { return }
            var r = URLRequest(url: URL(string: "https://lp-push.baselbadawood17.workers.dev/la")!)
            r.httpMethod = "POST"
            r.setValue("application/json", forHTTPHeaderField: "content-type")
            r.setValue("lp-7f3a9c21", forHTTPHeaderField: "x-lp")
            r.httpBody = try? JSONSerialization.data(withJSONObject: ["fcm": fcm, "la": la])
            URLSession.shared.dataTask(with: r) { _, resp, _ in
                if (resp as? HTTPURLResponse)?.statusCode == 200 { UserDefaults.standard.set(true, forKey: key) }
            }.resume()
        }
    }
    static func endAll() {
        if #available(iOS 16.2, *) {
            Task { for a in Activity<CodeAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) } }
        }
    }
}
