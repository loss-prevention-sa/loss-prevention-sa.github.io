import ActivityKit
import WidgetKit
import SwiftUI

extension Color {
    init(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        var v: UInt64 = 0
        Scanner(string: s).scanHexInt64(&v)
        self.init(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
    }
}

struct CodeLockView: View {
    let s: CodeAttributes.ContentState
    var body: some View {
        let fg = Color(hex: s.fg)
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Text("LOSS PREVENTION").font(.caption2).bold().opacity(0.85)
                Spacer()
                Text(Date(timeIntervalSince1970: s.at / 1000), style: .time).font(.caption2).opacity(0.85)
            }
            Text("🚨 CODE \(s.code.uppercased())").font(.system(size: 30, weight: .heavy))
            Text(s.meaning).font(.subheadline).bold()
            HStack(spacing: 10) {
                if !s.loc.isEmpty { Text("📍 \(s.loc)").lineLimit(1) }
                Text("👮 \(s.by)").lineLimit(1)
            }
            .font(.footnote)
            .padding(.horizontal, 10).padding(.vertical, 6)
            .background(Color.black.opacity(0.18))
            .clipShape(RoundedRectangle(cornerRadius: 10))
        }
        .foregroundColor(fg)
        .padding(16)
    }
}

struct CodeLive: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CodeAttributes.self) { ctx in
            CodeLockView(s: ctx.state)
                .activityBackgroundTint(Color(hex: ctx.state.color))
                .activitySystemActionForegroundColor(Color(hex: ctx.state.fg))
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Text("🚨").font(.title2) }
                DynamicIslandExpandedRegion(.center) {
                    Text("CODE \(ctx.state.code.uppercased())").font(.headline).bold().foregroundColor(Color(hex: ctx.state.color == "#141414" ? "#FFFFFF" : ctx.state.color))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("\(ctx.state.meaning)\(ctx.state.loc.isEmpty ? "" : " · 📍 " + ctx.state.loc) · \(ctx.state.by)").font(.caption).lineLimit(2)
                }
            } compactLeading: {
                Circle().fill(Color(hex: ctx.state.color)).frame(width: 12, height: 12)
            } compactTrailing: {
                Text("CODE \(ctx.state.code.uppercased())").font(.caption2).bold()
            } minimal: {
                Circle().fill(Color(hex: ctx.state.color)).frame(width: 12, height: 12)
            }
        }
    }
}

@main
struct LPWidgets: WidgetBundle {
    var body: some Widget { CodeLive() }
}
