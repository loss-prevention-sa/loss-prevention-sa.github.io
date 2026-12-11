import Foundation
import ActivityKit

@available(iOS 16.1, *)
struct CodeAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var code: String
        var meaning: String
        var loc: String
        var by: String
        var color: String
        var fg: String
        var at: Double
    }
    var name: String
}
