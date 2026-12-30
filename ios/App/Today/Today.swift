import SwiftUI
import WidgetKit

struct Summary: Decodable {
    let day: String
    let count: Int
    let titles: [String]
}
struct DayEntry: TimelineEntry {
    let date: Date
    let summary: Summary?
}
struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> DayEntry {
        DayEntry(date: .now, summary: Summary(day: "", count: 3, titles: []))
    }
    func getSnapshot(in context: Context, completion: @escaping (DayEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : entries()[0])
    }
    private func entries() -> [DayEntry] {
        let data = UserDefaults(suiteName: "group.app.highfive.daily")?.data(forKey: "days") ?? Data()
        let days = (try? JSONDecoder().decode([Summary].self, from: data)) ?? []
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        let cal = Calendar.current
        let now = Date()
        return (0...7).map { index in
            let date = index == 0 ? now : cal.date(byAdding: .day, value: index, to: cal.startOfDay(for: now))!
            return DayEntry(date: date, summary: days.first { $0.day == formatter.string(from: date) })
        }
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<DayEntry>) -> Void) {
        completion(Timeline(entries: entries(), policy: .never))
    }
}
struct TodayView: View {
    let entry: DayEntry
    @Environment(\.widgetFamily) var family
    @ViewBuilder var content: some View {
        if let day = entry.summary {
            if family == .accessoryInline {
                Text("Highfive · \(day.count) left")
            } else {
                VStack(alignment: .leading, spacing: 1) {
                    Label("Highfive · \(day.count) left", systemImage: "checklist").font(.caption.bold())
                    if day.titles.isEmpty {
                        Text(day.count == 0 ? "All clear for today" : "Open today’s list").font(.caption)
                    } else {
                        ForEach(day.titles.indices, id: \.self) { index in
                            Text("○ " + day.titles[index]).font(.caption).lineLimit(1).privacySensitive()
                        }
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            Text("Open Highfive to refresh").font(.caption)
        }
    }
    var body: some View {
        if #available(iOS 17.0, *) {
            content.containerBackground(for: .widget) { Color.clear }
        } else {
            content
        }
    }
}
@main
struct HighfiveToday: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HighfiveToday", provider: Provider()) { entry in
            TodayView(entry: entry).widgetURL(URL(string: "highfive-daily://today"))
        }
        .configurationDisplayName("Today")
        .description("See remaining tasks and your first two priorities.")
        .supportedFamilies([.accessoryInline, .accessoryRectangular])
    }
}
