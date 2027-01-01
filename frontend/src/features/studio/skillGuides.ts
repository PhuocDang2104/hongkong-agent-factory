import type { NativeSkill, Recipe } from './recipes'
import { aiNamesVi, aiSkills } from './aiSkills'

type Guide = { title: string; summary: string; explanation: string }
function guide(title: string, summary: string, explanation: string): Guide {
  return { title, summary, explanation }
}

const skillGuides: Record<NativeSkill, { en: Guide; vi: Guide }> = {
  x: {
    en: guide('Read X posts', 'Your agent finds and reads posts on X about a topic you choose.',
      'Describe what you want to follow. You could ask, “What are people on X saying about remote work?”'),
    vi: guide('Đọc bài đăng trên X', 'Agent tìm và đọc bài đăng trên X về chủ đề bạn chọn.',
      'Bạn mô tả chủ đề mình quan tâm. Chẳng hạn, bạn có thể hỏi “Mọi người trên X nói gì về việc làm từ xa?”'),
  },
  facebook: {
    en: guide('Read Facebook posts', 'Your agent finds and reads Facebook posts about your topic.',
      'Describe the posts you want to find. For example, you could say “Find Facebook posts about weekend events in Hanoi.”'),
    vi: guide('Đọc bài đăng trên Facebook', 'Agent tìm và đọc bài đăng trên Facebook về chủ đề bạn chọn.',
      'Bạn mô tả nội dung muốn tìm. Ví dụ, bạn có thể nói “Tìm các bài đăng trên Facebook về sự kiện cuối tuần ở Hà Nội”.'),
  },
  linkedin: {
    en: guide('Read LinkedIn posts', 'Your agent finds and reads LinkedIn posts about your topic.',
      'Tell your agent which topic, industry or company interests you. You could ask it to find posts about hiring trends in technology.'),
    vi: guide('Đọc bài đăng trên LinkedIn', 'Agent tìm và đọc bài đăng trên LinkedIn về chủ đề bạn chọn.',
      'Bạn cho agent biết chủ đề, ngành hoặc công ty mình quan tâm. Chẳng hạn, bạn có thể nhờ agent tìm các bài viết về xu hướng tuyển dụng trong ngành công nghệ.'),
  },
  apify: {
    en: guide('Apify', 'Choose X, Facebook, LinkedIn or the public tender board.',
      'Pick a platform in node settings. Apify reads the public ATOMS training site with synthetic supplier post snapshots and tender notices. The one-hour cache is shared by all platforms.'),
    vi: guide('Apify', 'Chọn X, Facebook, LinkedIn hoặc bảng mời thầu.',
      'Chọn nền tảng trong cài đặt node. Apify đọc bài đăng mô phỏng và thông báo mời thầu trên trang ATOMS. Các nguồn dùng chung bộ nhớ đệm một giờ.'),
  },
  rss: {
    en: guide('Read news', 'Your agent finds and reads news about a topic you choose.',
      'Describe the topic and add a place or time if it matters. You could ask, “What’s in the news about public transport in Hanoi this week?”'),
    vi: guide('Đọc tin tức', 'Agent tìm và đọc tin tức về chủ đề bạn quan tâm.',
      'Bạn mô tả chủ đề muốn theo dõi và có thể nói thêm địa điểm hoặc thời gian. Chẳng hạn, bạn có thể hỏi “Tuần này có tin gì về giao thông công cộng ở Hà Nội?”'),
  },
  input: {
    en: guide('Enter a list', 'Save a list of items for your agent to use again.',
      'When you set up the agent, type or paste one item per line. For example, save a list of products once and your agent can use the same list each time it runs.'),
    vi: guide('Nhập danh sách', 'Lưu danh sách để agent dùng lại mỗi lần chạy.',
      'Khi thiết lập agent, bạn nhập hoặc dán mỗi mục vào một dòng. Chẳng hạn, bạn chỉ cần nhập danh sách sản phẩm một lần để agent dùng lại cho các báo cáo sau.'),
  },
  imageInput: {
    en: guide('Read text from an image', 'Turn a photo of a receipt or form into text you can edit.',
      'When you run the agent, choose a PNG or JPEG image up to 5 MB. The text appears on screen so you can correct a price or a date before using it in a report.'),
    vi: guide('Đọc chữ trong ảnh', 'Lấy chữ từ ảnh hóa đơn hoặc biểu mẫu để bạn kiểm tra và chỉnh sửa.',
      'Khi chạy agent, bạn chọn ảnh PNG hoặc JPEG tối đa 5 MB. Nội dung trong ảnh sẽ hiện ra để bạn sửa những chỗ như số tiền hay ngày tháng trước khi lập báo cáo.'),
  },
  documentInput: {
    en: guide('Read a PDF or Office file', 'Review the text from a PDF, DOCX, XLSX or PPTX before extracting a table.',
      'Choose one sample file up to 3 MB at Run. ATOMS reads embedded text. On enabled systems you can confirm a separate SCNet or Qwen request for that file.'),
    vi: guide('Đọc tệp PDF hoặc Office', 'Kiểm tra nội dung PDF, DOCX, XLSX hoặc PPTX trước khi lập bảng.',
      'Chọn một tệp mẫu tối đa 3 MB khi chạy. ATOMS đọc phần chữ có sẵn. Nếu hệ thống hỗ trợ, bạn có thể xác nhận gửi riêng tệp này cho SCNet hoặc Qwen.'),
  },
  textInput: {
    en: guide('Read text and files', 'Give your agent notes, sales figures or a list of orders to work with.',
      'When you run the agent, paste your text or choose a TXT or CSV file. If an order shows the wrong quantity, you can correct it on screen. Your agent uses the corrected number in the next step.'),
    vi: guide('Đọc văn bản và tệp', 'Cho agent đọc ghi chú, số liệu bán hàng hoặc danh sách đơn hàng.',
      'Khi chạy agent, bạn dán nội dung hoặc chọn tệp TXT hay CSV. Nếu một đơn hàng ghi sai số lượng, bạn có thể sửa ngay trên màn hình. Agent sẽ dùng số đã sửa cho bước tiếp theo.'),
  },
  extract: {
    en: guide('Clean up text', 'Make text easier to read and reuse.',
      'Your agent removes extra spaces and # symbols throughout the text. You can use the result without editing each line by hand.'),
    vi: guide('Làm sạch văn bản', 'Giúp văn bản dễ đọc và dễ dùng lại hơn.',
      'Agent bỏ khoảng trắng thừa và dấu # trong toàn bộ văn bản. Bạn có thể dùng ngay kết quả mà không cần sửa từng dòng.'),
  },
  parse: {
    en: guide('Format list items', 'Give every item the same layout so you can compare them easily.',
      'When a line has several parts, your agent evens out the spacing between them. The content and order stay the same.'),
    vi: guide('Định dạng danh sách', 'Trình bày các mục theo cùng một cách để bạn dễ so sánh.',
      'Khi một dòng gồm nhiều phần, agent chỉnh lại khoảng cách giữa các phần cho đều nhau. Nội dung và thứ tự vẫn giữ nguyên.'),
  },
  merge: {
    en: guide('Combine lists', 'Bring several lists together in one place.',
      'Choose the lists you want to combine. Your agent puts them into one list and keeps every item, including duplicates.'),
    vi: guide('Gộp danh sách', 'Gom nhiều danh sách thành một danh sách chung.',
      'Bạn chọn các danh sách cần gộp. Agent gom tất cả các mục vào cùng một danh sách, kể cả những mục trùng nhau.'),
  },
  filter: {
    en: guide('Filter by keyword', 'Keep only items that contain the words you choose.',
      'Enter one or more words or phrases, separated by commas. Your agent keeps any item that contains at least one of them.'),
    vi: guide('Lọc theo từ khóa', 'Chỉ giữ những mục có chứa từ khóa bạn chọn.',
      'Bạn nhập một hoặc nhiều từ khóa, cách nhau bằng dấu phẩy. Agent giữ lại những mục chứa ít nhất một trong các từ khóa đó.'),
  },
  unique: {
    en: guide('Remove duplicates', 'Keep one copy of each item in a list.',
      'Your agent compares whole lines and keeps just one copy of repeated rows. It ignores differences in capitalization and accents.'),
    vi: guide('Xóa mục trùng lặp', 'Mỗi mục chỉ xuất hiện một lần trong danh sách.',
      'Agent so sánh từng dòng và chỉ giữ một bản khi các dòng trùng nhau. Agent bỏ qua khác biệt về dấu, chữ hoa và chữ thường.'),
  },
  limit: {
    en: guide('Limit results', 'Choose how many items to keep from the top of a list.',
      'Pick a number from 1 to 100. Your agent starts at the top of the list and keeps that many items in their original order.'),
    vi: guide('Giới hạn kết quả', 'Chọn số mục bạn muốn giữ lại từ đầu danh sách.',
      'Bạn chọn số lượng từ 1 đến 100. Agent lấy các mục từ đầu danh sách theo số lượng bạn chọn và giữ nguyên thứ tự.'),
  },
  hitl: {
    en: guide('Ask for approval', 'Pause so you can review the result before work continues.',
      'Connect the step you want to review to HITL, then connect HITL to the next step. The workflow pauses until you approve it and stops if you decline.'),
    vi: guide('Chờ phê duyệt', 'Tạm dừng để bạn kiểm tra kết quả trước khi agent làm tiếp.',
      'Nối bước cần kiểm tra với HITL, rồi nối HITL với bước tiếp theo. Agent chờ bạn duyệt rồi mới làm tiếp. Nếu bạn từ chối, quy trình kết thúc.'),
  },
  vision: {
    en: guide('Read image captions', 'Include photo captions when reading a post.',
      'Your agent reads the captions that come with the photos. This helps you find posts even when the words you want appear only in a caption.'),
    vi: guide('Đọc chú thích ảnh', 'Đọc cả phần chú thích đi kèm ảnh trong bài đăng.',
      'Agent đọc phần chữ đi kèm từng ảnh. Nhờ vậy, bạn vẫn tìm được bài đăng khi từ khóa chỉ xuất hiện trong chú thích ảnh.'),
  },
  analyze: {
    en: guide('Find new stories', 'Skip headlines you have already seen.',
      'Give your agent a list of stories you covered yesterday. It compares the incoming headlines with that list and keeps only the ones that do not match.'),
    vi: guide('Lọc tin mới', 'Bỏ qua những tiêu đề bạn đã xem trước đó.',
      'Bạn cho agent xem danh sách tiêu đề trong bản tin hôm qua. Agent so sánh với các tiêu đề vừa nhận và chỉ giữ lại những tin mới.'),
  },
  model: {
    en: guide('Prepare a news brief', 'Preview a short news brief or a count of stories by topic.',
      'Pair this with Find new stories and choose a format. The AI model demo can show a headline list or tell you how many new stories cover each topic.'),
    vi: guide('Soạn bản tin', 'Xem thử bản tin ngắn hoặc số lượng tin theo từng chủ đề.',
      'Bạn kết hợp kỹ năng này với Lọc tin mới rồi chọn cách trình bày. Bản mô phỏng AI model có thể liệt kê tiêu đề hoặc đếm số tin mới theo chủ đề.'),
  },
  tableReport: {
    en: guide('Create a table and summary', 'Turn the text you review into a report with sources.',
      'For an order report, choose details such as the order number and total. You get a summary and a table of up to 20 rows. Each row includes a quote so you can check the figures.'),
    vi: guide('Lập bảng và tóm tắt', 'Tạo báo cáo kèm trích dẫn từ nội dung bạn đã kiểm tra.',
      'Khi lập báo cáo đơn hàng, bạn có thể chọn mã đơn và tổng tiền. Agent tạo bản tóm tắt và bảng tối đa 20 dòng. Mỗi dòng có trích dẫn để bạn đối chiếu số liệu.'),
  },
  stt: {
    en: guide(aiSkills.stt[0], 'Read what each person said during a call.',
      'In the sample call, a customer asks which document is missing. You can read the prepared transcript to find the answer without replaying the call.'),
    vi: guide(aiNamesVi.stt, 'Đọc lại lời của từng người trong cuộc gọi.',
      'Trong cuộc gọi mẫu, khách hàng hỏi cần bổ sung giấy tờ gì. Bạn có thể tìm câu trả lời trong phần hội thoại đã được chép sẵn mà không cần nghe lại cuộc gọi.'),
  },
  tts: {
    en: guide(aiSkills.tts[0], 'Check the wording of a message before it is read aloud.',
      'Try a short reminder such as “Your appointment is tomorrow at 9.” The preview displays the script so you can check names, times and wording. It does not produce an audio file.'),
    vi: guide(aiNamesVi.tts, 'Kiểm tra nội dung thông báo trước khi đọc thành tiếng.',
      'Bạn có thể thử với câu “Lịch hẹn của bạn là 9 giờ sáng mai”. Bản xem thử hiển thị lời đọc để bạn kiểm tra cách diễn đạt và giờ hẹn. Ở đây chưa có âm thanh.'),
  },
  conversationSummary: {
    en: guide(aiSkills.conversationSummary[0], 'Get a short recap of a call or chat.',
      'Start with the written conversation. The preview picks up to three different sentences so you can quickly check what the customer asked and what was discussed.'),
    vi: guide(aiNamesVi.conversationSummary, 'Đọc nhanh nội dung chính của cuộc gọi hoặc đoạn chat.',
      'Từ lời thoại đã chép lại, bản xem thử chọn tối đa ba câu khác nhau. Bạn có thể đọc nhanh để nắm câu hỏi của khách hàng và nội dung hai bên đã trao đổi.'),
  },
  ocr: {
    en: guide(aiSkills.ocr[0], 'Turn the words in a photo or scan into text you can reuse.',
      'The sample document shows the text already read from a scan. For example, you can use the invoice number INV-72 in a report without typing it again.'),
    vi: guide(aiNamesVi.ocr, 'Lấy chữ từ ảnh chụp hoặc bản quét để bạn dùng lại.',
      'Trong hồ sơ mẫu, OCR đã đọc sẵn số hóa đơn INV-72 từ bản quét. Bạn có thể dùng số này để lập báo cáo mà không cần gõ lại.'),
  },
  informationExtraction: {
    en: guide(aiSkills.informationExtraction[0], 'Pick out case numbers, invoice numbers and transport details.',
      'The agent looks for familiar labels in the sample document. If it finds an invoice number such as INV-72, it lists that value next to its label for you to check.'),
    vi: guide(aiNamesVi.informationExtraction, 'Tìm mã hồ sơ, số hóa đơn và thông tin chứng từ vận tải.',
      'Khi bạn cần kiểm tra một hồ sơ, agent tìm và liệt kê riêng từng thông tin, chẳng hạn mã hồ sơ TF-1041 và số hóa đơn INV-72. Bạn có thể đối chiếu ngay hai mã này.'),
  },
  documentSummary: {
    en: guide(aiSkills.documentSummary[0], 'Get a short overview before reading a full document.',
      'Use the text of a sample document, such as a meeting note. The preview shows up to three different sentences so you can decide which parts to read in full.'),
    vi: guide(aiNamesVi.documentSummary, 'Đọc lướt nội dung chính trước khi xem toàn bộ tài liệu.',
      'Bạn có thể thử với một biên bản họp mẫu. Bản xem thử lấy tối đa ba câu khác nhau để bạn biết phần nào cần đọc kỹ hơn.'),
  },
  vnSocial: {
    en: guide(aiSkills.vnSocial[0], 'Follow what people are discussing across social media.',
      'Describe a topic or brand you want to follow. Your agent finds related posts in the training feed and summarizes the discussion.'),
    vi: guide(aiNamesVi.vnSocial, 'Theo dõi những gì mọi người đang bàn luận trên mạng xã hội.',
      'Bạn mô tả chủ đề hoặc thương hiệu muốn theo dõi. Agent tìm bài đăng liên quan trong dữ liệu thực hành và tóm tắt nội dung thảo luận.'),
  },
  sentiment: {
    en: guide(aiSkills.sentiment[0], 'See which comments sound positive, neutral or negative.',
      'The preview looks for words that suggest how a customer feels. It might label “fast delivery” as positive and “slow service” as negative. Review the labels in context.'),
    vi: guide(aiNamesVi.sentiment, 'Phân loại phản hồi tích cực, tiêu cực và trung lập.',
      'Agent dựa vào từ ngữ trong từng bình luận. Chẳng hạn, agent xếp “giao hàng nhanh” vào nhóm tích cực và “phục vụ chậm” vào nhóm tiêu cực. Bạn có thể đọc lại để kiểm tra.'),
  },
  smartbotIn: {
    en: guide(aiSkills.smartbotIn[0], 'Try handling a message from Zalo, Facebook, Viber or Telegram.',
      'Choose a channel and enter a sample message, such as a question about an order. The agent keeps the text and channel together so you can prepare a reply.'),
    vi: guide(aiNamesVi.smartbotIn, 'Thử xử lý tin nhắn từ Zalo, Facebook, Viber hoặc Telegram.',
      'Giả sử khách hỏi về đơn hàng qua Zalo. Khi bạn nhập câu hỏi đó, agent ghi lại cả nội dung lẫn tên kênh để bạn biết cần trả lời khách ở đâu.'),
  },
  smartbotRag: {
    en: guide(aiSkills.smartbotRag[0], 'Ask about a case or policy and check the source of the answer.',
      'Try asking what is missing from case TF-1041. Messaging checks the documents available to you and cites the source. If it needs more information, it asks you for a document number.'),
    vi: guide(aiNamesVi.smartbotRag, 'Tìm câu trả lời trong tài liệu và xem nguồn để kiểm tra.',
      'Bạn thử hỏi “Hồ sơ TF-1041 còn thiếu gì?” Messaging sẽ cho biết hồ sơ còn thiếu chứng từ vận tải và chỉ rõ nguồn để bạn đối chiếu. Nếu chưa đủ thông tin, Messaging sẽ hỏi thêm mã tài liệu.'),
  },
  smartbotReply: {
    en: guide(aiSkills.smartbotReply[0], 'See how a response would look in a customer chat.',
      'Choose the channel and a reply template. For a customer asking about an order, you can preview an acknowledgment and check the wording before using it.'),
    vi: guide(aiNamesVi.smartbotReply, 'Xem trước tin nhắn trả lời khách hàng trên kênh bạn chọn.',
      'Bạn chọn kênh và mẫu trả lời. Chẳng hạn, khi khách hỏi về đơn hàng, bạn có thể xem trước tin nhắn “Chúng tôi đã nhận được yêu cầu và sẽ sớm phản hồi”.'),
  },
  smartbotNotify: {
    en: guide(aiSkills.smartbotNotify[0], 'Turn a task result into a message for your team.',
      'Choose a channel and write a template for the update. The agent puts the result into the draft so you can see what a teammate would read.'),
    vi: guide(aiNamesVi.smartbotNotify, 'Dùng kết quả công việc để soạn tin báo cho nhóm.',
      'Chẳng hạn, sau khi kiểm tra hồ sơ, bạn muốn báo cho nhóm biết còn thiếu giấy tờ gì. Agent điền kết quả vào mẫu thông báo để bạn đọc lại trước khi gửi.'),
  },
}

function explainRule({ op, value }: Recipe['steps'][number], vi: boolean) {
  const term = '“' + value + '”'
  const rules: Record<typeof op, [string, string]> = {
    unique: ['bỏ các dòng trùng nhau', 'removes duplicate lines'],
    upper: ['đổi chữ thành chữ hoa', 'changes the text to uppercase'],
    lower: ['đổi chữ thành chữ thường', 'changes the text to lowercase'],
    sort: ['sắp xếp các dòng từ A đến Z', 'sorts the lines from A to Z'],
    clean: ['bỏ dấu # và khoảng trắng thừa', 'removes # symbols and extra spaces'],
    email: ['lấy các địa chỉ email trong văn bản', 'picks out the email addresses'],
    keep: ['giữ các dòng chứa ' + term, 'keeps lines containing ' + term],
    exclude: ['bỏ các dòng chứa ' + term, 'skips lines containing ' + term],
    limit: ['giữ ' + value + ' dòng đầu tiên', value === '1' ? 'keeps the first line' : 'keeps the first ' + value + ' lines'],
  }
  return rules[op][vi ? 0 : 1]
}

export function skillGuide(item: NativeSkill | Recipe, vi = false): Guide {
  const locale = vi ? 'vi' : 'en'
  if (typeof item === 'string') return skillGuides[item][locale]
  const base = item.base && skillGuides[item.base][locale]
  if (base && !item.steps.length) return { ...base, title: item.name }
  const actions = item.steps.map(step => explainRule(step, vi))
  const lead = base ? (vi ? 'Sau khi có kết quả, agent ' : 'Once the result is ready, your agent ') : (vi ? 'Agent ' : 'Your agent ')
  const sentences: string[] = []
  for (let i = 0; i < actions.length; i += 3) {
    const part = actions.slice(i, i + 3)
    const last = part.pop()
    const start = i === 0 ? lead : vi ? 'Tiếp theo, agent ' : 'Next, your agent '
    sentences.push(start + (part.length ? part.join(', ') + (vi ? ' rồi ' : ', then ') : '') + last + '.')
  }
  const summary = base ? base.summary : vi
    ? 'Dùng kỹ năng này để xử lý một danh sách, mỗi mục một dòng.'
    : 'Use this skill with a list that has one item per line.'
  const explanation = [base?.explanation, ...sentences].filter(Boolean).join(' ')
  return { title: item.name, summary, explanation }
}
