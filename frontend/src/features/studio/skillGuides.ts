import type { NativeSkill, Recipe } from './recipes'
import { vnptNamesVi, vnptSkills } from './vnptSkills'

type Guide = { title: string; summary: string; explanation: string }
function guide(title: string, summary: string, explanation: string): Guide {
  return { title, summary, explanation }
}

const skillGuides: Record<NativeSkill, { en: Guide; vi: Guide }> = {
  x: {
    en: guide('Read X posts', 'Try following a product launch with sample posts from X.',
      'Paste a few sample posts, one per line. Your agent treats each post as a separate item, so you can filter for the product name and skip unrelated updates.'),
    vi: guide('Đọc bài đăng trên X', 'Thử theo dõi một sản phẩm mới qua các bài đăng mẫu trên X.',
      'Bạn dán mỗi bài đăng mẫu vào một dòng. Agent đọc từng bài riêng nên bạn có thể lọc theo tên sản phẩm để bỏ qua các tin không liên quan.'),
  },
  facebook: {
    en: guide('Read Facebook posts', 'Review sample Facebook posts together with their photo captions.',
      'A shop might put the name of a new product in a photo caption. Your agent keeps that caption with the sample post so you can search both for the product name.'),
    vi: guide('Đọc bài đăng Facebook', 'Xem nội dung bài đăng mẫu trên Facebook cùng chú thích ảnh.',
      'Đôi khi cửa hàng chỉ ghi tên sản phẩm trong chú thích ảnh. Agent giữ cả phần chú thích để bạn có thể tìm tên sản phẩm trong bài đăng lẫn chú thích.'),
  },
  linkedin: {
    en: guide('Read LinkedIn updates', 'Follow company news and product announcements in sample posts.',
      'Use the sample LinkedIn posts to try making a company newsletter. Your agent reads each update separately so you can pick out launches or hiring news.'),
    vi: guide('Đọc tin trên LinkedIn', 'Theo dõi tin doanh nghiệp và sản phẩm mới qua các bài đăng mẫu.',
      'Khi làm bản tin tuần, bạn có thể dùng các bài đăng mẫu trên LinkedIn. Agent đọc từng bài riêng để bạn dễ lọc tin ra mắt sản phẩm hoặc tuyển dụng.'),
  },
  rss: {
    en: guide('Read news headlines', 'Browse sample headlines grouped by topic in a news feed.',
      'Each sample story comes with a topic and a headline. For a travel newsletter, you could keep just the stories marked “Travel” and use their headlines in your brief.'),
    vi: guide('Đọc tiêu đề tin tức', 'Xem tiêu đề và chủ đề của từng bản tin mẫu.',
      'Mỗi tin mẫu có một chủ đề đi kèm tiêu đề. Nếu đang làm bản tin du lịch, bạn có thể lọc những tin thuộc chủ đề “Du lịch” rồi dùng các tiêu đề đó cho bản tin.'),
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
  textInput: {
    en: guide('Read text and files', 'Give your agent notes, sales figures or a list of orders to work with.',
      'When you run the agent, paste your text or choose a TXT or CSV file. If an order shows the wrong quantity, you can correct it on screen. Your agent uses the corrected number in the next step.'),
    vi: guide('Đọc văn bản và tệp', 'Cho agent đọc ghi chú, số liệu bán hàng hoặc danh sách đơn hàng.',
      'Khi chạy agent, bạn dán nội dung hoặc chọn tệp TXT hay CSV. Nếu một đơn hàng ghi sai số lượng, bạn có thể sửa ngay trên màn hình. Agent sẽ dùng số đã sửa cho bước tiếp theo.'),
  },
  extract: {
    en: guide('Clean up text', 'Remove # symbols and extra spaces without changing the words.',
      'If you copy a post that says “#Summer   sale”, the agent turns it into “Summer sale”. You can reuse the cleaned text in a report without tidying each line by hand.'),
    vi: guide('Dọn văn bản', 'Bỏ dấu # và khoảng trắng thừa mà vẫn giữ nguyên từ ngữ.',
      'Chẳng hạn, agent đổi “#Ưu đãi mùa hè” thành “Ưu đãi mùa hè”. Bạn có thể đưa nội dung này vào báo cáo mà không cần sửa từng dòng.'),
  },
  parse: {
    en: guide('Format headlines', 'Make the spacing between each topic and headline consistent.',
      'News sources often use different spacing. Your agent turns both “Travel|New routes” and “Travel |New routes” into “Travel | New routes” so the list is easier to scan.'),
    vi: guide('Định dạng tiêu đề tin', 'Căn đều khoảng cách giữa chủ đề và tiêu đề của từng tin.',
      'Mỗi nguồn tin có thể trình bày hơi khác nhau. Agent đưa cả “Du lịch|Đường bay mới” và “Du lịch |Đường bay mới” về cùng một dạng “Du lịch | Đường bay mới”.'),
  },
  merge: {
    en: guide('Combine lists', 'Bring items from different sources together in one list.',
      'You can combine headlines and social posts for a weekly brief. The agent puts both lists together and keeps every entry, including any that appear twice.'),
    vi: guide('Gộp danh sách', 'Tập hợp các mục từ nhiều nguồn vào một danh sách.',
      'Khi làm bản tin tuần, bạn có thể gộp tin báo chí và bài đăng mạng xã hội. Agent giữ lại tất cả các mục, kể cả những mục trùng nhau.'),
  },
  filter: {
    en: guide('Filter by keyword', 'Keep only items that mention a topic you care about.',
      'To find delivery problems in customer feedback, enter “late, missing” as your keywords. The agent keeps a line if it contains either word.'),
    vi: guide('Lọc theo từ khóa', 'Chỉ giữ những mục có nhắc đến chủ đề bạn quan tâm.',
      'Để tìm phản hồi về việc giao hàng, bạn có thể nhập “giao chậm, thiếu hàng”. Agent sẽ giữ những dòng chứa ít nhất một trong hai cụm từ đó.'),
  },
  unique: {
    en: guide('Remove duplicates', 'Keep just one copy of repeated rows in a list.',
      'If the same headline appears in two sources, your agent keeps it once. It compares the entire line and ignores differences in capitalization and accents.'),
    vi: guide('Xóa dòng trùng', 'Chỉ giữ một bản của mỗi dòng bị lặp trong danh sách.',
      'Nếu hai nguồn đăng cùng một tiêu đề, agent chỉ giữ lại một lần. Khi so sánh cả dòng, agent bỏ qua khác biệt về chữ hoa, chữ thường và dấu.'),
  },
  limit: {
    en: guide('Keep the first few items', 'Shorten a long list to the number of items you need.',
      'Choose a number from 1 to 100. If you choose 5, the agent keeps the first five items in their current order, so put your priorities at the top.'),
    vi: guide('Giới hạn số mục', 'Rút gọn danh sách theo số lượng bạn cần.',
      'Bạn chọn một số từ 1 đến 100. Nếu chọn 5, agent giữ lại năm mục đầu tiên theo thứ tự hiện có. Hãy đưa các mục quan trọng lên đầu danh sách.'),
  },
  hitl: {
    en: guide('Ask for approval', 'Pause the work until someone checks the result.',
      'For example, you can ask to review a draft before the next task begins. The agent waits for a decision. Approving lets it continue, while rejecting ends the run.'),
    vi: guide('Chờ phê duyệt', 'Để người phụ trách kiểm tra kết quả trước khi agent làm tiếp.',
      'Chẳng hạn, bạn muốn xem lại bản nháp trước khi chuyển sang việc tiếp theo. Agent sẽ dừng để chờ bạn duyệt. Nếu bạn từ chối, lượt chạy kết thúc.'),
  },
  vision: {
    en: guide('Read image captions', 'Use the captions already attached to sample photos.',
      'A sample post might describe a photo as “New store opening”. The agent reads that caption as text, so a keyword search can find the post without analyzing the photo itself.'),
    vi: guide('Đọc chú thích ảnh', 'Dùng phần mô tả có sẵn của ảnh trong bài đăng mẫu.',
      'Ví dụ, ảnh đã có chú thích “Khai trương cửa hàng mới”. Agent lấy phần chữ này để bạn tìm bài theo từ khóa mà không cần phân tích ảnh.'),
  },
  analyze: {
    en: guide('Find new stories', 'Skip headlines you have already seen.',
      'Give your agent a list of stories you covered yesterday. It compares the incoming headlines with that list and keeps only the ones that do not match.'),
    vi: guide('Lọc tin mới', 'Bỏ qua những tiêu đề bạn đã xem trước đó.',
      'Bạn cho agent xem danh sách tiêu đề trong bản tin hôm qua. Agent so sánh với các tiêu đề vừa nhận và chỉ giữ lại những tin mới.'),
  },
  model: {
    en: guide('Prepare a news brief', 'Preview a short news brief or a count of stories by topic.',
      'Pair this with Find new stories and choose a format. The ChatGPT demo can show a headline list or tell you how many new stories cover each topic.'),
    vi: guide('Soạn bản tin', 'Xem thử bản tin ngắn hoặc số lượng tin theo từng chủ đề.',
      'Bạn kết hợp kỹ năng này với Lọc tin mới rồi chọn cách trình bày. Bản mô phỏng ChatGPT có thể liệt kê tiêu đề hoặc đếm số tin mới theo chủ đề.'),
  },
  tableReport: {
    en: guide('Create a table and summary', 'Turn the text you review into a report with sources.',
      'For an order report, choose details such as the order number and total. You get a summary and a table of up to 20 rows. Each row includes a quote so you can check the figures.'),
    vi: guide('Lập bảng và tóm tắt', 'Tạo báo cáo kèm trích dẫn từ nội dung bạn đã kiểm tra.',
      'Khi lập báo cáo đơn hàng, bạn có thể chọn mã đơn và tổng tiền. Agent tạo bản tóm tắt và bảng tối đa 20 dòng. Mỗi dòng có trích dẫn để bạn đối chiếu số liệu.'),
  },
  stt: {
    en: guide(vnptSkills.stt[0], 'Read what each person said during a call.',
      'In the sample call, a customer asks which document is missing. You can read the prepared transcript to find the answer without replaying the call.'),
    vi: guide(vnptNamesVi.stt, 'Đọc lại lời của từng người trong cuộc gọi.',
      'Trong cuộc gọi mẫu, khách hàng hỏi cần bổ sung giấy tờ gì. Bạn có thể tìm câu trả lời trong phần hội thoại đã được chép sẵn mà không cần nghe lại cuộc gọi.'),
  },
  tts: {
    en: guide(vnptSkills.tts[0], 'Check the wording of a message before it is read aloud.',
      'Try a short reminder such as “Your appointment is tomorrow at 9.” The preview displays the script so you can check names, times and wording. It does not produce an audio file.'),
    vi: guide(vnptNamesVi.tts, 'Kiểm tra nội dung thông báo trước khi đọc thành tiếng.',
      'Bạn có thể thử với câu “Lịch hẹn của bạn là 9 giờ sáng mai”. Bản xem thử hiển thị lời đọc để bạn kiểm tra cách diễn đạt và giờ hẹn. Ở đây chưa có âm thanh.'),
  },
  conversationSummary: {
    en: guide(vnptSkills.conversationSummary[0], 'Get a short recap of a call or chat.',
      'Start with the written conversation. The preview picks up to three different sentences so you can quickly check what the customer asked and what was discussed.'),
    vi: guide(vnptNamesVi.conversationSummary, 'Đọc nhanh nội dung chính của cuộc gọi hoặc đoạn chat.',
      'Từ lời thoại đã chép lại, bản xem thử chọn tối đa ba câu khác nhau. Bạn có thể đọc nhanh để nắm câu hỏi của khách hàng và nội dung hai bên đã trao đổi.'),
  },
  ocr: {
    en: guide(vnptSkills.ocr[0], 'Turn the words in a photo or scan into text you can reuse.',
      'The sample document shows the text already read from a scan. For example, you can use the invoice number INV-72 in a report without typing it again.'),
    vi: guide(vnptNamesVi.ocr, 'Lấy chữ từ ảnh chụp hoặc bản quét để bạn dùng lại.',
      'Trong hồ sơ mẫu, OCR đã đọc sẵn số hóa đơn INV-72 từ bản quét. Bạn có thể dùng số này để lập báo cáo mà không cần gõ lại.'),
  },
  informationExtraction: {
    en: guide(vnptSkills.informationExtraction[0], 'Pick out case numbers, invoice numbers and transport details.',
      'The agent looks for familiar labels in the sample document. If it finds an invoice number such as INV-72, it lists that value next to its label for you to check.'),
    vi: guide(vnptNamesVi.informationExtraction, 'Tìm mã hồ sơ, số hóa đơn và thông tin chứng từ vận tải.',
      'Khi bạn cần kiểm tra một hồ sơ, agent tìm và liệt kê riêng từng thông tin, chẳng hạn mã hồ sơ TF-1041 và số hóa đơn INV-72. Bạn có thể đối chiếu ngay hai mã này.'),
  },
  documentSummary: {
    en: guide(vnptSkills.documentSummary[0], 'Get a short overview before reading a full document.',
      'Use the text of a sample document, such as a meeting note. The preview shows up to three different sentences so you can decide which parts to read in full.'),
    vi: guide(vnptNamesVi.documentSummary, 'Đọc lướt nội dung chính trước khi xem toàn bộ tài liệu.',
      'Bạn có thể thử với một biên bản họp mẫu. Bản xem thử lấy tối đa ba câu khác nhau để bạn biết phần nào cần đọc kỹ hơn.'),
  },
  vnSocial: {
    en: guide(vnptSkills.vnSocial[0], 'See which topics people discuss in a sample social feed.',
      'Browse example posts from vnSocial alongside their topics. You might spot comments on payments or support and choose one topic to explore in more detail.'),
    vi: guide(vnptNamesVi.vnSocial, 'Tìm hiểu các chủ đề được nhắc đến trong bài đăng mẫu.',
      'Bạn xem các bài đăng mẫu từ vnSocial cùng chủ đề của từng bài. Chẳng hạn, bạn có thể chọn xem kỹ hơn những phản hồi về thanh toán hoặc hỗ trợ khách hàng.'),
  },
  sentiment: {
    en: guide(vnptSkills.sentiment[0], 'See which comments sound positive, neutral or negative.',
      'The preview looks for words that suggest how a customer feels. It might label “fast delivery” as positive and “slow service” as negative. Review the labels in context.'),
    vi: guide(vnptNamesVi.sentiment, 'Phân loại phản hồi tích cực, tiêu cực và trung lập.',
      'Agent dựa vào từ ngữ trong từng bình luận. Chẳng hạn, agent xếp “giao hàng nhanh” vào nhóm tích cực và “phục vụ chậm” vào nhóm tiêu cực. Bạn có thể đọc lại để kiểm tra.'),
  },
  smartbotIn: {
    en: guide(vnptSkills.smartbotIn[0], 'Try handling a message from Zalo, Facebook, Viber or Telegram.',
      'Choose a channel and enter a sample message, such as a question about an order. The agent keeps the text and channel together so you can prepare a reply.'),
    vi: guide(vnptNamesVi.smartbotIn, 'Thử xử lý tin nhắn từ Zalo, Facebook, Viber hoặc Telegram.',
      'Giả sử khách hỏi về đơn hàng qua Zalo. Khi bạn nhập câu hỏi đó, agent ghi lại cả nội dung lẫn tên kênh để bạn biết cần trả lời khách ở đâu.'),
  },
  smartbotRag: {
    en: guide(vnptSkills.smartbotRag[0], 'Ask about a case or policy and check the source of the answer.',
      'Try asking what is missing from case TF-1041. SmartBot checks the documents available to you and cites the source. If it needs more information, it asks you for a document number.'),
    vi: guide(vnptNamesVi.smartbotRag, 'Tìm câu trả lời trong tài liệu và xem nguồn để kiểm tra.',
      'Bạn thử hỏi “Hồ sơ TF-1041 còn thiếu gì?” SmartBot sẽ cho biết hồ sơ còn thiếu chứng từ vận tải và chỉ rõ nguồn để bạn đối chiếu. Nếu chưa đủ thông tin, SmartBot sẽ hỏi thêm mã tài liệu.'),
  },
  smartbotReply: {
    en: guide(vnptSkills.smartbotReply[0], 'See how a response would look in a customer chat.',
      'Choose the channel and a reply template. For a customer asking about an order, you can preview an acknowledgment and check the wording before using it.'),
    vi: guide(vnptNamesVi.smartbotReply, 'Xem trước tin nhắn trả lời khách hàng trên kênh bạn chọn.',
      'Bạn chọn kênh và mẫu trả lời. Chẳng hạn, khi khách hỏi về đơn hàng, bạn có thể xem trước tin nhắn “Chúng tôi đã nhận được yêu cầu và sẽ sớm phản hồi”.'),
  },
  smartbotNotify: {
    en: guide(vnptSkills.smartbotNotify[0], 'Turn a task result into a message for your team.',
      'Choose a channel and write a template for the update. The agent puts the result into the draft so you can see what a teammate would read.'),
    vi: guide(vnptNamesVi.smartbotNotify, 'Dùng kết quả công việc để soạn tin báo cho nhóm.',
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
