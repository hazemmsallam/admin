// Venue Studio, the seating builders and the 3D editor.
(() => {
    'use strict';
    const {pattern, t} = window.AdminLanguage;
    window.AdminLanguage.add({
        'Venue Studio · Interactive draft': 'استوديو تصميم القاعات · مسودة تفاعلية',
        'Venue Studio': 'استوديو القاعات',
        'Local draft': 'مسودة محلية',
        'Hall layout': 'مخطط القاعة',
        'Disconnected': 'انقطع الاتصال',
        'Open V2 Editor from the hall page in the admin console.': 'افتح محرّر V2 من صفحة القاعة في لوحة الإدارة.',
        'Hall data unavailable. Reopen V2 from the hall page.': 'بيانات القاعة غير متاحة. أعد فتح محرّر V2 من صفحة القاعة.',
        'Apply to editor': 'تطبيق في المحرّر',
        'Undo (Ctrl Z)': 'تراجع (Ctrl Z)',
        'Redo (Ctrl Y)': 'إعادة (Ctrl Y)',
        'Undo': 'تراجع',
        'Redo': 'إعادة',
        'Hide panel': 'إخفاء اللوحة',
        'Show panel': 'إظهار اللوحة',
        'Auditorium Builder': 'تصميم قاعة العرض',
        'Auditorium': 'قاعة العرض',
        'Builder': 'تصميم',
        'Amphitheatre': 'المسرح المدرّج',
        '3D preview': 'معاينة ثلاثية الأبعاد',
        'Export JSON': 'تصدير JSON',
        'Venue drawing area': 'مساحة رسم القاعة',
        'Zoom out': 'تصغير',
        'Zoom in': 'تكبير',
        'Fit to screen': 'ملاءمة للشاشة',
        'Select': 'تحديد',
        'Pan': 'تحريك',
        'Room': 'القاعة',
        'Section': 'قسم',
        'Seats': 'مقاعد',
        'Stand': 'مدرّج',
        'Tables': 'طاولات',
        'Stage': 'المنصّة',
        'Entrance': 'مدخل',
        'Outline': 'الحدود',
        'New': 'جديد',
        'sections': 'أقسام',
        'tables': 'طاولات',
        'seats': 'مقاعد',
        'GA': 'دخول عام',
        'Entrance label': 'لافتة المدخل',
        'Gate line': 'خط البوابة',
        'Gate recess': 'تجويف البوابة',
        'Gate': 'بوابة',
        'Screen': 'شاشة',
        'Entrance pieces': 'عناصر المدخل',
        'Click for a standard line or drag between endpoints.': 'انقر لرسم خط عادي أو اسحب بين نقطتي النهاية.',
        'Click to place or drag to size the entrance label.': 'انقر لوضع لافتة المدخل أو اسحب لتحديد حجمها.',
        'Click to place or drag to size the gate recess.': 'انقر لوضع تجويف البوابة أو اسحب لتحديد حجمه.',
        'Click to place or drag to size the gate.': 'انقر لوضع البوابة أو اسحب لتحديد حجمها.',
        'Click corners · Enter to finish · Esc to cancel': 'انقر لتحديد الزوايا · اضغط Enter للإنهاء أو Esc للإلغاء',
        'Drag to move · Scroll to zoom': 'اسحب للتحريك · مرّر للتكبير والتصغير',
        'Drag the canvas': 'اسحب مساحة الرسم',
        'Drag a rectangle to place': 'اسحب لرسم مستطيل وتحديد الموضع',
        'Green = aligned · Purple = center': 'الأخضر للمحاذاة · البنفسجي للتوسيط',
        'Green = aligned · Purple = center · Alt for free move': 'الأخضر للمحاذاة · البنفسجي للتوسيط · اضغط Alt للتحريك الحر',
        'Properties': 'الخصائص',
        'Layers': 'الطبقات',
        'Room size': 'أبعاد القاعة',
        'Resize room': 'تغيير أبعاد القاعة',
        'Auto fit · On': 'المقاس التلقائي · مفعّل',
        'Auto fit · Off': 'المقاس التلقائي · معطّل',
        'Auto fit leaves 40 px around the layout. Applying a manual size turns it off.': 'يترك المقاس التلقائي هامشًا قدره 40 بكسل حول المخطط. يتعطّل عند ضبط الأبعاد يدويًا.',
        'Width (px)': 'العرض (بكسل)',
        'Height (px)': 'الارتفاع (بكسل)',
        'Depth (px)': 'العمق (بكسل)',
        '+25% space': 'زيادة المساحة 25٪',
        'Apply size': 'تطبيق الأبعاد',
        'Pick an object': 'اختر عنصرًا',
        'Select a section to change its layout, or draw a new one with the tools on the left.': 'اختر قسمًا لتعديل مخططه أو ارسم قسمًا جديدًا باستخدام شريط الأدوات.',
        'Duplicate': 'تكرار',
        'Remove': 'إزالة',
        'Label (optional)': 'التسمية (اختياري)',
        'Stand name': 'اسم المدرّج',
        'Name': 'الاسم',
        '+ Add entrance piece': '+ إضافة عنصر للمدخل',
        'Seating layout': 'توزيع المقاعد',
        'Rows': 'الصفوف',
        'Curved': 'منحني',
        'Fan': 'مروحي',
        'Round': 'دائري',
        'Rectangle': 'مستطيل',
        'Square': 'مربّع',
        'Tables / row': 'طاولات لكل صف',
        'Seats / row': 'مقاعد لكل صف',
        'Chairs / table': 'كراسي لكل طاولة',
        'Curvature': 'الانحناء',
        'Drag an orange dot to stretch one edge. White corners resize the whole stage.': 'اسحب نقطة برتقالية لتمديد إحدى الحواف. اسحب الزوايا البيضاء لتغيير حجم المنصّة بالكامل.',
        'Runway': 'منصّة ممتدّة',
        'Redraw outline': 'إعادة رسم الحدود',
        'Finish outline': 'إكمال الحدود',
        'Choose at least three corners.': 'اختر ثلاث زوايا على الأقل.',
        'Draw a larger outline.': 'ارسم حدودًا أوسع.',
        'Click inside the selected section or press Esc.': 'انقر داخل القسم المحدّد أو اضغط Esc.',
        'Room dimensions must be between 320 × 240 and 12,000 × 12,000.': 'يجب أن تتراوح أبعاد القاعة بين 320 × 240 و12,000 × 12,000.',
        'Move the objects inside the new room bounds first.': 'انقل العناصر إلى داخل حدود القاعة الجديدة أولًا.',
        'No seats fit the outline.': 'لا تتّسع المساحة المحدّدة لأي مقعد.',
        'Enlarge this section or reduce the seat count.': 'وسّع هذا القسم أو قلّل عدد المقاعد.',
        'Give every stand a name and numbered seats.': 'أدخل اسمًا لكل مدرّج وأضف إليه مقاعد مرقّمة.',
        'Give each sales section a name.': 'أدخل اسمًا لكل قسم بيع.',
        'Give each section a name.': 'أدخل اسمًا لكل قسم.',
        'Use distinct full seat labels.': 'استخدم تسمية كاملة وفريدة لكل مقعد.',
        'Use up to 5,000 seats, 500 sections and 1,000 objects.': 'الحد الأقصى 5,000 مقعد و500 قسم و1,000 عنصر.',

        // Preview and camera.
        'Venue · 3D': 'القاعة · عرض ثلاثي الأبعاد',
        'Focus on': 'تركيز على',
        'Room style': 'نمط القاعة',
        'Luxury Ballroom': 'قاعة احتفالات فاخرة',
        'Classic': 'كلاسيكي',
        'Edit room': 'تعديل القاعة',
        'View mode': 'وضع العرض',
        'Inside': 'من الداخل',
        'Fit room': 'عرض القاعة كاملة',
        'Top view': 'عرض علوي',
        'Close ×': 'إغلاق ×',
        'Whole theatre': 'المسرح بالكامل',
        'Whole room': 'القاعة بالكامل',
        'All furniture': 'كل الأثاث',
        'Seating area': 'منطقة الجلوس',
        'Event poster': 'ملصق الفعالية',
        'Plain background': 'خلفية سادة',
        'Choose image…': 'اختيار صورة…',
        'No poster for this event': 'لا يوجد ملصق لهذه الفعالية',
        'Image unavailable': 'الصورة غير متاحة',
        'Choose a PNG, JPEG or WebP image.': 'اختر صورة بصيغة PNG أو JPEG أو WebP.',
        'Local image': 'صورة محلية',
        'Events unavailable': 'الفعاليات غير متاحة',
        'Events unavailable · Choose a local image': 'الفعاليات غير متاحة · اختر صورة من جهازك',
        'Preparing venue…': 'جارٍ تجهيز القاعة…',
        'Move': 'تحريك',
        '+ Section': '+ قسم',
        '+ Seats': '+ مقاعد',
        '+ Stand': '+ مدرّج',
        '+ Tables': '+ طاولات',
        '+ Entrance': '+ مدخل',
        'Drag to look around · Scroll to walk · Right-drag to move sideways': 'اسحب للنظر حولك · مرّر للمشي · اسحب بزر الفأرة الأيمن للتحرّك جانبيًا',
        'Drag to orbit · Scroll or pinch to zoom · Right-drag to pan · Double-click to focus': 'اسحب للدوران · مرّر أو استخدم إصبعين للتكبير والتصغير · اسحب بزر الفأرة الأيمن للتحريك · انقر مرتين للتركيز',
        'Software view · Drag to orbit · Scroll or pinch to zoom · Right-drag to pan · Double-click to focus': 'عرض برمجي · اسحب للدوران · مرّر أو استخدم إصبعين للتكبير والتصغير · اسحب بزر الفأرة الأيمن للتحريك · انقر مرتين للتركيز',
        'Mark corners on the floor, then finish the outline.': 'حدّد الزوايا على الأرضية ثم أكمل رسم الحدود.',
        'Drag furniture to move · Drag empty space to orbit · Right-drag or Shift + drag to pan · Scroll to zoom': 'اسحب الأثاث لنقله · اسحب في مساحة فارغة للدوران · اسحب بالزر الأيمن أو مع Shift للتحريك · مرّر للتكبير والتصغير',
        'Drag on the floor to place an object.': 'اسحب على الأرضية لوضع عنصر.',
        'Not enough space for this table.': 'لا توجد مساحة كافية لهذه الطاولة.',

        // Seat, row and price controls.
        'Edit seating': 'تعديل المقاعد',
        'Move row': 'تحريك صف',
        'Single chair': 'كرسي واحد',
        '+ Chair': '+ كرسي',
        'Multi-select': 'تحديد متعدّد',
        'Number seats': 'ترقيم المقاعد',
        'Sales sections': 'أقسام البيع',
        'Preview auto assignment': 'معاينة التخصيص التلقائي',
        'Sales section · this stand only': 'قسم البيع · هذا المدرّج فقط',
        'Move the stand as a unit. Use Sales sections to group seats by price.': 'حرّك المدرّج بالكامل. استخدم أقسام البيع لتجميع المقاعد حسب السعر.',
        'Drag the section background to move everything together.': 'اسحب خلفية القسم لتحريك كل عناصره معًا.',
        'Click free space inside this section to place a chair.': 'انقر في مساحة فارغة داخل هذا القسم لوضع كرسي.',
        'Row': 'الصف',
        'New row': 'صف جديد',
        'Drag one chair or click to edit its number and label.': 'اسحب كرسيًا أو انقر عليه لتعديل رقمه وتسميته.',
        'Seat number': 'رقم المقعد',
        'Seat label': 'تسمية المقعد',
        'Apply changes': 'تطبيق التغييرات',
        'Set chair numbers and counts under table settings.': 'اضبط أرقام الكراسي وعددها في إعدادات الطاولة.',
        'Choose row': 'اختر صفًا',
        'Click a seat or choose a row': 'انقر على مقعد أو اختر صفًا',
        'Click seats to add or remove them. Drag a selected seat to move the group.': 'انقر على المقاعد لإضافتها إلى التحديد أو إزالتها منه. اسحب مقعدًا محدّدًا لتحريك المجموعة.',
        'Clear': 'مسح',
        'Space evenly': 'توزيع بالتساوي',
        'After removal': 'بعد الإزالة',
        'Keep other numbers': 'إبقاء الأرقام الأخرى',
        'Close gaps in affected rows': 'سدّ فجوات الترقيم في الصفوف المتأثرة',
        'Sequence': 'تسلسل الترقيم',
        'Restart in each row': 'البدء من جديد في كل صف',
        'Continuous': 'متواصل',
        'Order': 'الترتيب',
        'Horizontal': 'أفقي',
        'Column': 'عمود',
        'Column layout': 'توزيع العمود',
        'Column angle (°)': 'زاوية العمود (°)',
        'Apply column layout': 'تطبيق توزيع العمود',
        'Move column': 'تحريك عمود',
        'Drag a chair to move its entire column. Columns follow positions in each row.': 'اسحب كرسيًا لتحريك العمود كاملًا. يُحسب العمود حسب ترتيب الكرسي داخل كل صف.',
        'Count columns from': 'عدّ الأعمدة من',
        'Sales section': 'قسم البيع',
        'All seats on this stand': 'كل مقاعد المدرّج',
        'Click a starting chair or choose a direction. Counting wraps to the beginning.': 'اختر كرسي البداية من الخريطة أو حدّد الاتجاه. بعد آخر كرسي يكمل العدّ من البداية.',
        'Start automatically': 'تحديد البداية تلقائيًا',
        '{section} = section name': 'اسم القسم = {section}',
        'Pick a seat in this section.': 'اختر كرسيًا من هذا القسم.',
        'Vertical': 'عمودي',
        'First row': 'الصف الأول',
        'Front': 'الأمامي',
        'Back': 'الخلفي',
        'Direction within each row': 'الاتجاه داخل كل صف',
        'Left to right →': 'من اليسار إلى اليمين →',
        'Right to left ←': 'من اليمين إلى اليسار ←',
        'Top to bottom ↓': 'من الأعلى إلى الأسفل ↓',
        'Bottom to top ↑': 'من الأسفل إلى الأعلى ↑',
        'Current number order': 'الترتيب الحالي للأرقام',
        'Reverse number order': 'عكس ترتيب الأرقام',
        'From': 'من',
        'To': 'إلى',
        'Count': 'العدّ',
        'Ascending': 'تصاعدي',
        'Descending': 'تنازلي',
        'Minimum digits': 'أقل عدد من الخانات',
        'Label pattern': 'نمط التسمية',
        '{row} = row label · {n} = seat number': 'تسمية الصف = {row} · رقم المقعد = {n}',
        'Apply numbering': 'تطبيق الترقيم',
        'Select individual seats in a row.': 'حدّد مقاعد فردية في صف واحد.',
        'Keep at least one chair or remove the entire section.': 'أبقِ كرسيًا واحدًا على الأقل أو أزل القسم بالكامل.',
        'This hall already has 5,000 seats.': 'بلغ عدد مقاعد هذه القاعة 5,000 مقعد.',
        'Choose a shorter row label.': 'اختر تسمية أقصر للصف.',
        'Use a shorter row label.': 'استخدم تسمية أقصر للصف.',
        'Pick a chair or switch to Section.': 'اختر كرسيًا أو انتقل إلى وضع القسم.',
        'Pick a chair in this sales section.': 'اختر كرسيًا في قسم البيع هذا.',
        'Use the panel to number this section.': 'استخدم اللوحة لترقيم مقاعد هذا القسم.',
        'Select loose seats. Use table controls for table chairs.': 'حدّد المقاعد المستقلّة. استخدم أدوات الطاولة لكراسي الطاولات.',
        'Click any chair to lay out its row, or drag to move the whole row.': 'انقر على أي كرسي لتنسيق صفّه أو اسحبه لتحريك الصف بالكامل.',
        'These chairs belong to a table. Drag them together or edit the table layout.': 'هذه الكراسي تابعة لطاولة. اسحبها معًا أو عدّل توزيع الطاولة.',
        'Edit table': 'تعديل الطاولة',
        'Add a second chair to this row to adjust its layout.': 'أضف كرسيًا ثانيًا إلى الصف لتعديل توزيعه.',
        'Row layout': 'توزيع الصف',
        'Straight': 'مستقيم',
        'Arc': 'قوس',
        'Bend (−180° to +180°)': 'الانحناء (من ‎−180° إلى ‎+180°)',
        'Arc needs at least three chairs.': 'يتطلّب القوس ثلاثة كراسٍ على الأقل.',
        'Centre spacing (px)': 'المسافة بين المراكز (بكسل)',
        'Row angle in section (°)': 'زاوية الصف داخل القسم (°)',
        'Apply row layout': 'تطبيق توزيع الصف',
        'Seats stay in number order around the row centre. Drag to move this row.': 'تبقى المقاعد مرتّبة حسب أرقامها حول مركز الصف. اسحب لتحريك الصف.',
        'Check spacing and angles. An arc needs a nonzero bend.': 'تحقّق من المسافات والزوايا. يجب أن يكون انحناء القوس غير صفري.',
        'Keep the whole chair inside this section.': 'أبقِ الكرسي بالكامل داخل هذا القسم.',
        'Leave space between seats and tables.': 'اترك مسافة بين المقاعد والطاولات.',
        'Use table numbering for chairs at a table.': 'استخدم ترقيم الطاولات للكراسي التابعة لطاولة.',
        'Use seat numbers from 1 to 100,000.': 'استخدم أرقام مقاعد من 1 إلى 100,000.',
        'Use 1–6 digits.': 'استخدم من 1 إلى 6 خانات.',
        'Include {n} in the label pattern.': 'أدرج {n} في نمط التسمية.',
        'Shorten the pattern. Seat labels allow 16 characters.': 'اختصر النمط. الحد الأقصى لتسمية المقعد 16 حرفًا.',
        'Select seats to number.': 'حدّد المقاعد المراد ترقيمها.',
        'Choose ascending or descending numbers.': 'اختر الترقيم التصاعدي أو التنازلي.',
        'Choose a seat direction.': 'اختر اتجاه ترقيم المقاعد.',
        'Enter a seat label of 1–16 characters.': 'أدخل تسمية للمقعد من 1 إلى 16 حرفًا.',
        'Select at least three seats in one row.': 'حدّد ثلاثة مقاعد على الأقل في صف واحد.',
        'Select seats on this stand. Set prices separately on each event.': 'حدّد المقاعد في هذا المدرّج. اضبط الأسعار لكل فعالية على حدة.',
        'Columns': 'أعمدة',
        'Individual': 'فردي',
        'Select all': 'تحديد الكل',
        'Assign to': 'تخصيص إلى',
        '+ New sales section': '+ قسم بيع جديد',
        'Section name': 'اسم القسم',
        'Colour': 'اللون',
        'Different service fees · choose one per ticket': 'رسوم خدمة مختلفة · اختر رسمًا موحّدًا لكل تذكرة',
        'Update name and colour': 'تحديث الاسم واللون',
        'On this stand': 'في هذا المدرّج',
        'Select all seats here in this section': 'تحديد كل مقاعد هذا القسم هنا',
        'Choose a section above to select its seats. Changing a shared section updates it on every stand.': 'اختر قسمًا أعلاه لتحديد مقاعده. يسري تعديل القسم المشترك على كل المدرّجات.',
        'Choose a section name and colour.': 'اختر اسمًا ولونًا للقسم.',
        'Select at least one seat.': 'حدّد مقعدًا واحدًا على الأقل.',
        'Enter one service fee per ticket for this new section.': 'أدخل رسم خدمة موحّدًا لكل تذكرة في هذا القسم الجديد.',

        // Simulated assignment.
        'Simulate': 'محاكاة',
        'Set blocks': 'تحديد المجموعات',
        'Click chairs in physical order in one row or table. Use a different block across an aisle. Other chairs stay automatic.': 'انقر على الكراسي حسب ترتيبها الفعلي في صف أو حول طاولة. ابدأ مجموعة أخرى عبر الممر. تظل بقية الكراسي في الوضع التلقائي.',
        'Block': 'المجموعة',
        'First position': 'الموضع الأول',
        'Apply physical order': 'تطبيق الترتيب الفعلي',
        'Clear selection': 'إلغاء التحديد',
        'Return selection to auto': 'إعادة المحدّد إلى الوضع التلقائي',
        'Reset section to auto': 'إعادة القسم إلى الوضع التلقائي',
        'Click seats to mark them unavailable for this simulation. No reservation is made.': 'انقر على المقاعد لجعلها غير متاحة في هذه المحاكاة. لن يُسجّل أي حجز.',
        'Seats to assign': 'مقاعد للتخصيص',
        'Checking…': 'جارٍ التحقّق…',
        'Try again': 'إعادة المحاولة',
        'Preview assignment': 'معاينة التخصيص',
        'Suggested': 'مقترح',
        'Clear simulated holds': 'مسح حجوزات المحاكاة المؤقتة',
        'Together': 'مقاعد متجاورة',
        'Split in one row': 'مقاعد متفرّقة في صف واحد',
        'Same table, split seats': 'مقاعد متفرّقة حول طاولة واحدة',
        'Split across groups': 'موزّعة على مجموعات',
        'Finish this row or clear the selection first.': 'أكمل هذا الصف أو ألغِ التحديد أولًا.',
        'Choose a quantity within the simulated available seats.': 'اختر عددًا لا يتجاوز المقاعد المتاحة في المحاكاة.',
        'Reset all manual positions in this section?': 'هل تريد إعادة ضبط كل المواضع اليدوية في هذا القسم؟',
        'Use a block and positions from 1 to 5,000.': 'استخدم أرقامًا من 1 إلى 5,000 للمجموعة والمواضع.',

        // Tables and sales.
        '+ Table': '+ طاولة',
        'Add & arrange': 'إضافة وترتيب',
        'Drag a tabletop with its chairs. Add & arrange reflows this section.': 'اسحب سطح الطاولة لنقلها مع كراسيها. يعيد خيار «إضافة وترتيب» توزيع هذا القسم.',
        'Reset to generated seating': 'استعادة التوزيع التلقائي للمقاعد',
        'Place tables in a seated section to sell them.': 'ضع الطاولات في قسم به مقاعد لإتاحتها للبيع.',
        'Table sales': 'بيع الطاولات',
        'Set up table sales': 'إعداد بيع الطاولات',
        'Booking defaults': 'إعدادات الحجز الافتراضية',
        'Has chairs': 'تضمّ كراسي',
        'Yes': 'نعم',
        'No': 'لا',
        'Sell by': 'وحدة البيع',
        'Individual seats': 'مقاعد فردية',
        'Whole table': 'الطاولة كاملة',
        'Issue tickets': 'إصدار التذاكر',
        'One per table': 'تذكرة لكل طاولة',
        'One per seat': 'تذكرة لكل مقعد',
        'One ticket per purchased seat.': 'تذكرة واحدة لكل مقعد تم شراؤه.',
        'Guest capacity': 'عدد الضيوف',
        'Whole table · one ticket for the group.': 'الطاولة كاملة · تذكرة واحدة للمجموعة.',
        'Set prices and overrides in the event.': 'اضبط الأسعار والاستثناءات في إعدادات الفعالية.',
        'Keep the table and all chairs inside the section.': 'أبقِ الطاولة وكل كراسيها داخل القسم.',
        'Leave space between tables and seats.': 'اترك مسافة بين الطاولات والمقاعد.',
        'Enlarge the section before adding another table.': 'وسّع القسم قبل إضافة طاولة أخرى.',
        'Adjust the section dimensions to fit these tables.': 'عدّل أبعاد القسم ليتّسع لهذه الطاولات.',
        'Enlarge the section to keep the existing rows.': 'وسّع القسم للاحتفاظ بالصفوف الحالية.',
        'Choose a seated section.': 'اختر قسمًا به مقاعد.',
        'Switch the section to Flat before adding tables.': 'حوّل القسم إلى الوضع المسطّح قبل إضافة الطاولات.',
        'No free spot. Use Add & arrange to redistribute this section, or enlarge it.': 'لا توجد مساحة خالية. استخدم «إضافة وترتيب» لإعادة توزيع القسم أو وسّعه.',
        'Enlarge this section or use fewer tables.': 'وسّع هذا القسم أو قلّل عدد الطاولات.',
        'Table order': 'ترتيب الطاولات',
        'Horizontal · rows': 'أفقي · صفوف',
        'Vertical · columns': 'عمودي · أعمدة',
        'First chair · front is top': 'الكرسي الأول · المقدّمة في الأعلى',
        'Front left': 'الأمامي الأيسر',
        'Front right': 'الأمامي الأيمن',
        'Back right': 'الخلفي الأيمن',
        'Back left': 'الخلفي الأيسر',
        'Chair direction': 'اتجاه الكراسي',
        'Clockwise': 'مع عقارب الساعة',
        'Counterclockwise': 'عكس عقارب الساعة',
        'First number per table': 'الرقم الأول لكل طاولة',
        'Order follows the section before rotation. Select a table to edit individual labels.': 'يتبع الترتيب اتجاه القسم قبل التدوير. اختر طاولة لتعديل التسميات الفردية.',
        'Apply labels': 'تطبيق التسميات',
        'Leave blank for automatic numbering.': 'اترك الحقل فارغًا للترقيم التلقائي.',
        'Adjust the table range.': 'عدّل نطاق ترقيم الطاولات.',
        'Drag the tabletop to move it with its chairs.': 'اسحب سطح الطاولة لنقلها مع كراسيها.',
        'Shape': 'الشكل',
        'Chairs': 'الكراسي',
        'Remove table': 'إزالة الطاولة',
        'Keep one table or remove the whole section.': 'أبقِ طاولة واحدة أو أزل القسم بالكامل.',
        'No space here. Drop on another table to swap, or enlarge the section.': 'لا توجد مساحة هنا. أفلت الطاولة فوق أخرى لتبديل موضعيهما أو وسّع القسم.',
        'Chair numbers cannot exceed 100,000.': 'لا يمكن أن تتجاوز أرقام الكراسي 100,000.',
        'Generate up to 400 tables and 4,000 chairs at a time.': 'يمكن إنشاء 400 طاولة و4,000 كرسي كحد أقصى في المرة الواحدة.',
        'Use at most 8 characters per table number including prefix.': 'استخدم 8 أحرف كحد أقصى لرقم الطاولة بما فيها البادئة.',
        'Not enough chair spacing. Increase table size or reduce chair size or count.': 'المسافة بين الكراسي غير كافية. كبّر الطاولة أو قلّل حجم الكراسي أو عددها.',

        // Stands and terraces.
        'Tiered seating': 'مقاعد متدرّجة',
        'General admission': 'دخول عام',
        'Tickets are sold by quantity. A terrace has no numbered chairs.': 'تُباع التذاكر بالعدد. لا توجد كراسٍ مرقّمة في منطقة الوقوف.',
        'Indoor steps · 0 for flat': 'الدرجات الداخلية · 0 لسطح مستوٍ',
        'Capacity': 'السعة',
        'First height': 'الارتفاع الأول',
        'Step rise': 'ارتفاع الدرجة',
        'Edit amphitheatre': 'تعديل المسرح المدرّج',
        'Create a stand': 'إنشاء مدرّج',
        'Click the floor to place it, or drag to size it. Each seat gets a number.': 'انقر على الأرضية لوضع المدرّج أو اسحب لتحديد حجمه. سيُرقّم كل مقعد.',
        'Seating height': 'ارتفاع المقاعد',
        'Flat': 'مسطّح',
        'Outdoor': 'خارجي',
        'Indoor': 'داخلي',
        'Levels': 'المستويات',
        'Seats / level': 'مقاعد لكل مستوى',
        'Resize seating grid': 'تغيير أبعاد شبكة المقاعد',
        'Evenly space seats within each block. Review any removals before saving.': 'وزّع المقاعد بالتساوي داخل كل مجموعة. راجع العناصر المحذوفة قبل الحفظ.',
        'Resize rows': 'تغيير حجم الصفوف',
        'Reverse front and back': 'تبديل المقدّمة والخلف',
        'Front ↑ Top · Flip': 'المقدّمة ↑ أعلى · عكس',
        'Front → Right · Flip': 'المقدّمة → يمين · عكس',
        'Front ← Left · Flip': 'المقدّمة ← يسار · عكس',
        'Front ↓ Bottom · Flip': 'المقدّمة ↓ أسفل · عكس',
        'First level (px)': 'المستوى الأول (بكسل)',
        'Step rise (px)': 'ارتفاع الدرجة (بكسل)',
        'Individual level heights': 'ارتفاع كل مستوى',
        'Clear a height to use the regular step rise.': 'امسح قيمة الارتفاع لاستخدام الارتفاع المعتاد للدرجة.',
        'Use 1–60 levels and 1–100 seats per level.': 'اختر من 1 إلى 60 مستوى، ومن 1 إلى 100 مقعد لكل مستوى.',
        'Keep the hall within 5,000 seats.': 'يجب ألّا يتجاوز عدد المقاعد في القاعة 5,000 مقعد.',
        'Keep at least one seat per block.': 'أبقِ مقعدًا واحدًا على الأقل في كل مجموعة.',
        'Enlarge the stand or choose fewer seats.': 'وسّع المدرّج أو قلّل عدد المقاعد.',
        'This grid does not fit the outline. Try fewer seats or a rectangular stand.': 'لا تتّسع الحدود لهذه الشبكة. جرّب تقليل المقاعد أو استخدام مدرّج مستطيل.',
        'Keep one independent sales section on this stand before flattening it.': 'أبقِ قسم بيع مستقلًا واحدًا في هذا المدرّج قبل تسطيحه.',
        'Keep the top step at or below 300.': 'يجب ألّا يتجاوز ارتفاع الدرجة العليا 300.',
        'Keep the top level within 300 px and the hall within 5,000 seats.': 'الحد الأقصى لارتفاع المستوى الأعلى 300 بكسل ولسعة القاعة 5,000 مقعد.',
        'Drag a larger area or reduce the number of seats.': 'اسحب لتحديد مساحة أكبر أو قلّل عدد المقاعد.',

        // Auditorium builder.
        'By section': 'حسب القسم',
        'Custom shape': 'تخصيص الهيكل',
        'Culture Palace keeps the same stage, tiers and aisles. Choose what each section sells or leave it empty.': 'يبقى المسرح والمدرّجات والممرّات ثابتة في قصر الثقافة. حدّد نوع التذاكر والعدد لكل قسم أو اتركه فارغًا.',
        'Empty': 'فارغ',
        'Upper terrace': 'المدرّج العلوي',
        'Upper Terrace': 'المدرّج العلوي',
        'Centre Box': 'المقصورة الوسطى',
        'Rear Left': 'الخلفي الأيسر',
        'Rear Centre': 'الخلفي الأوسط',
        'Rear Right': 'الخلفي الأيمن',
        'Edit auditorium': 'تعديل قاعة العرض',
        'Use up to 5,000 numbered seats.': 'الحد الأقصى 5,000 مقعد مرقّم.',
        'Not enough row space in this section.': 'مساحة الصفوف في هذا القسم غير كافية.',
        'Invalid section position.': 'موضع القسم غير صالح.',
        'Restore the Culture Palace preset': 'استعادة إعدادات قصر الثقافة',
        'Culture Palace': 'قصر الثقافة',
        'preset': 'الافتراضي',
        'Close builder': 'إغلاق أداة التصميم',
        'Total capacity': 'السعة الإجمالية',
        'Numbered seats': 'مقاعد مرقّمة',
        'Standing': 'وقوف',
        'Plan': 'المخطط',
        'Live 3D': 'عرض ثلاثي الأبعاد مباشر',
        'Focus preview on': 'تركيز المعاينة على',
        'Fit': 'ملاءمة',
        'Top': 'من الأعلى',
        'Preparing 3D…': 'جارٍ تجهيز العرض ثلاثي الأبعاد…',
        'Main floor': 'الصالة الرئيسية',
        'Total numbered seats': 'إجمالي المقاعد المرقّمة',
        'Floor blocks': 'مجموعات الصالة',
        'Aisle width (px)': 'عرض الممر (بكسل)',
        'Seats left after the box, wings and rear stands go to the main floor.': 'تُخصّص المقاعد المتبقية بعد المقصورة والأجنحة والمدرّجات الخلفية للصالة الرئيسية.',
        'Side balconies': 'الشرفات الجانبية',
        'Wings': 'الأجنحة',
        'Both sides': 'الجانبان',
        'Left only': 'اليسار فقط',
        'Right only': 'اليمين فقط',
        'None': 'بلا',
        'Wing share (%)': 'نسبة الأجنحة (٪)',
        'Bend (°)': 'الانحناء (°)',
        'Adjust wing bend in degrees': 'ضبط انحناء الجناح بالدرجات',
        'Wing and rear shares use the numbered seats outside the centre box.': 'تُحسب نسب الأجنحة والمدرّجات الخلفية من المقاعد المرقّمة خارج المقصورة الوسطى.',
        'Rear stands & centre box': 'المدرّجات الخلفية والمقصورة الوسطى',
        'Rear share (%)': 'نسبة المقاعد الخلفية (٪)',
        'Centre box seats': 'مقاعد المقصورة الوسطى',
        'Use 10–45% for the stands. Set either value to 0 to remove that area.': 'اختر نسبة من 10٪ إلى 45٪ للمدرّجات. اضبط قيمة أي منطقة على 0 لإزالتها.',
        'Standing terrace': 'مدرّج الوقوف',
        'Standing tickets': 'تذاكر الوقوف',
        'Steps': 'الدرجات',
        'General admission adds to the seated capacity. Use 0 tickets for no terrace.': 'تُضاف تذاكر الدخول العام إلى سعة المقاعد. أدخل 0 لإزالة مدرّج الوقوف.',
        'Replace this draft, including manual edits': 'استبدال هذه المسودة بما فيها التعديلات اليدوية',
        'Changes stay in the draft until you save the hall. Removing sections can remove their prices.': 'تبقى التغييرات في المسودة حتى تحفظ القاعة. قد تؤدي إزالة الأقسام إلى حذف أسعارها.',
        'Cancel': 'إلغاء',
        'Apply to draft and open the 3D editor': 'تطبيق على المسودة وفتح المحرّر ثلاثي الأبعاد',
        'Edit in 3D': 'تعديل ثلاثي الأبعاد',
        'Replace draft': 'استبدال المسودة',
        'Use layout': 'استخدام المخطط',
        'Retry 3D': 'إعادة محاولة العرض ثلاثي الأبعاد',
        '3D unavailable. The plan is still editable.': 'العرض ثلاثي الأبعاد غير متاح. لا يزال بإمكانك تعديل المخطط.',
        'Set the rear share to 0 or a value from 10 to 45%.': 'اضبط نسبة المقاعد الخلفية على 0 أو اختر نسبة من 10٪ إلى 45٪.',
        'Left wing': 'الجناح الأيسر',
        'Right wing': 'الجناح الأيمن',
        'Rear stands': 'المدرّجات الخلفية',
        'Centre box': 'المقصورة الوسطى',
        'Choose 3 or 5 floor blocks.': 'اختر 3 أو 5 مجموعات في الصالة.',
        'Choose 10–45% for rear seats, or 0 to remove them.': 'اختر نسبة من 10٪ إلى 45٪ للمقاعد الخلفية، أو 0 لإزالتها.',
        'Increase the seat count or reduce the number of blocks.': 'زد عدد المقاعد أو قلّل عدد المجموعات.',

        // Amphitheatre builder.
        'Sweep (°)': 'زاوية القوس (°)',
        'Radial aisles': 'ممرّات شعاعية',
        'Inner radius': 'نصف القطر الداخلي',
        'Row depth': 'عمق الصف',
        'Aisle width': 'عرض الممر',
        'Band gap': 'الفاصل بين النطاقات',
        'Row rise': 'ارتفاع الصف',
        'Width': 'العرض',
        'Depth': 'العمق',
        'Offset': 'الإزاحة',
        'Reset to the Amman Roman Theatre preset': 'استعادة إعدادات المدرّج الروماني في عمّان',
        'Amman preset': 'نموذج عمّان',
        'Close setup': 'إغلاق الإعدادات',
        'Entrances': 'المداخل',
        '2 gates': 'بوابتان',
        '4 gates': '4 بوابات',
        'Seating bands': 'نطاقات الجلوس',
        '+ Add band': '+ إضافة نطاق',
        'Start nearest the stage. Use 0 for automatic seat counts. General admission uses one capacity for the whole band.': 'ابدأ من أقرب نطاق إلى المنصّة. أدخل 0 لحساب عدد المقاعد تلقائيًا. يعتمد الدخول العام سعة واحدة للنطاق بأكمله.',
        'All numbered': 'ترقيم الكل',
        'All general admission': 'دخول عام للكل',
        'Individual row counts': 'عدد المقاعد في كل صف',
        'Enter one number per row, separated by commas. Use 0 to fit a row automatically. Clear the list to use the band setting.': 'أدخل عددًا لكل صف وافصل الأعداد بفاصلة إنجليزية (,). استخدم 0 لحساب عدد المقاعد في الصف تلقائيًا. امسح القائمة لاستخدام إعداد النطاق.',
        'Seat numbering': 'ترقيم المقاعد',
        'First seat': 'المقعد الأول',
        'Number from': 'بدء الترقيم من',
        'Left': 'اليسار',
        'Right': 'اليمين',
        'Spacing and height': 'التباعد والارتفاع',
        'Distances are in pixels. The top row can be up to 300 px high.': 'تُقاس المسافات بالبكسل. الحد الأقصى لارتفاع الصف الأعلى 300 بكسل.',
        'Stage shape': 'شكل المنصّة',
        'Chamfered': 'بزوايا مشطوفة',
        'Curved front': 'واجهة منحنية',
        'Dimensions are in pixels. Negative offsets move the stage left.': 'تُقاس الأبعاد بالبكسل. تحرّك الإزاحة السالبة المنصّة إلى اليسار.',
        'Replace the existing draft': 'استبدال المسودة الحالية',
        'Use': 'استخدم',
        'Save layout': 'حفظ المخطط',
        'in the hall editor to commit changes.': 'في محرّر القاعة لاعتماد التغييرات.',
        'Remove band': 'إزالة النطاق',
        'Ticket type': 'نوع التذكرة',
        'Use band setting': 'استخدام إعداد النطاق',
        'Use one or two letters for the first row, from A to ZZ.': 'استخدم حرفًا أو حرفين لاتينيين للصف الأول، من A إلى ZZ.',
        'First seat must be a whole number from 1 to 9,999.': 'يجب أن يكون رقم المقعد الأول عددًا صحيحًا من 1 إلى 9,999.',
        'Clear the individual row counts to edit this field.': 'امسح أعداد المقاعد الخاصة بالصفوف لتعديل هذا الحقل.',
        '0 fits each row automatically': 'أدخل 0 لحساب عدد المقاعد في كل صف تلقائيًا',
        'Choose left-to-right or right-to-left seat numbering.': 'اختر ترقيم المقاعد من اليسار إلى اليمين أو من اليمين إلى اليسار.',
        'Use one or two letters for the first row, for example A or AB.': 'استخدم حرفًا أو حرفين لاتينيين للصف الأول مثل A أو AB.',
        'Choose 0, 2 or 4 entrances.': 'اختر 0 أو 2 أو 4 مداخل.',
        'Choose a chamfered, rectangular, bowed or runway stage.': 'اختر منصّة مشطوفة الزوايا أو مستطيلة أو منحنية أو ممتدّة.',
        'Choose between 1 and 8 seating bands.': 'اختر من 1 إلى 8 نطاقات جلوس.',
        'Aisle exits overlap. Reduce the number or width of aisles, or increase the inner radius.': 'تتداخل مخارج الممرات. قلّل عدد الممرات أو عرضها أو زد نصف القطر الداخلي.',
        'The hall exceeds 5,000 seats. Reduce the number of rows or seats per row.': 'تجاوزت القاعة 5,000 مقعد. قلّل عدد الصفوف أو عدد المقاعد في كل صف.',
        'The room exceeds 12,000 units. Reduce the radius, row depth, gap or row count.': 'تجاوزت القاعة 12,000 وحدة. قلّل نصف القطر أو عمق الصف أو الفواصل أو عدد الصفوف.',
        'Choose an amphitheatre with rows to recover its settings.': 'اختر مسرحًا مدرّجًا يضم صفوفًا لاستعادة إعداداته.',
        'A stand needs a unique key, outline and seating levels.': 'يحتاج المدرّج إلى معرّف فريد وحدود ومستويات جلوس.',
        'Keep loose seats and tables in their own section outside stands.': 'أبقِ المقاعد المستقلّة والطاولات في قسم منفصل خارج المدرّجات.',
        'Reopen V2 from the saved hall.': 'أعد فتح محرّر V2 من القاعة المحفوظة.',
        'Ambiguous section reference. Reopen V2 from this hall.': 'تعذّر تحديد القسم. أعد فتح محرّر V2 من هذه القاعة.',
        'Ambiguous layout labels. Use the original editor.': 'تعذّر تمييز تسميات المخطط. استخدم المحرّر الأصلي.',
        'Duplicate physical slot.': 'الموضع الفعلي مكرّر.',
        'Layout exceeds the 12,000 px room limit.': 'تجاوز المخطط الحد الأقصى لأبعاد القاعة وهو 12,000 بكسل.',
        'Draw at least three stage corners.': 'ارسم ثلاث زوايا على الأقل للمنصّة.',
        'Stage edges cross. Undo a corner.': 'تتقاطع حواف المنصّة. تراجع عن آخر زاوية.',
        'Use distinct stage corners with an enclosed area.': 'حدّد زوايا مختلفة للمنصّة لتشكّل مساحة مغلقة.'
    });

    // Counts, dynamic controls and confirmations. Keep labels and names as supplied.
    pattern(/^V2 Editor · (.+)$/, 'محرّر V2 · $1');
    pattern(/^Could not display the venue: (.+)$/, 'تعذّر عرض القاعة. $1');
    pattern(/^Rotation · (-?[\d.]+)°$/, 'الدوران · $1°');
    pattern(/^(.+) is outside the room\.$/, '$1 خارج القاعة.');
    pattern(/^(.+) overlaps (.+)$/, 'يتداخل $1 مع $2');
    pattern(/^(.+) · Heights must increase from front to back and stay within 300 px\.$/, '$1 · يجب أن تزداد الارتفاعات من الأمام إلى الخلف دون تجاوز 300 بكسل.');
    pattern(/^(.+) · ((?:Adjust the table range|Duplicate (?:chair|table) .+|Keep the (?:table|whole chair) .+|Leave space between .+|Enlarge this section .+|No seats fit the outline)\.)$/, (_, name, issue) =>
        name + ' · ' + t(issue));
    pattern(/^(.+) · Parallel · Green = aligned · Purple = center( · Alt for free move)?$/, (_, name, alt) =>
        name + ' · متوازٍ · ' + t('Green = aligned · Purple = center' + (alt || '')));
    pattern(/^(.+) · (Δ [\d.]+°) · Green = aligned · Purple = center( · Alt for free move)?$/, (_, name, angle, alt) =>
        name + ' · ' + angle + ' · ' + t('Green = aligned · Purple = center' + (alt || '')));
    pattern(/^([\d,]+) seats?$/, '$1 مقعد');
    pattern(/^(\d+) tiers$/, '$1 درجات');
    pattern(/^([\d,]+) places$/, 'السعة $1');
    pattern(/^GA ·? ?([\d,]+)$/, 'دخول عام · $1');
    pattern(/^(\d+) tables? · (\d+) guests$/, 'طاولات $1 · ضيوف $2');
    pattern(/^(\d+) seats? \+ (\d+) tables? · (\d+) guests$/, 'مقاعد $1 + طاولات $2 · ضيوف $3');
    pattern(/^(\d+) places · (\d+) rows\. Tickets are sold by quantity\.$/, 'السعة $1 · عدد الصفوف $2. تُباع التذاكر بالعدد.');
    pattern(/^· (\d+) levels$/, '· عدد المستويات $1');
    pattern(/^Top level (\d+) px$/, 'المستوى الأعلى $1 بكسل');
    pattern(/^Level (\d+) · (\d+) seats$/, 'المستوى $1 · عدد المقاعد $2');
    pattern(/^Front (-?[\d.]+°) · Flip$/, 'المقدّمة $1 · عكس');
    pattern(/^Row (.+) · (\d+) seats?$/, 'الصف $1 · عدد المقاعد $2');
    pattern(/^(\d+) selected$/, 'المحدّد $1');
    pattern(/^Service fee per ticket · ([\d.]+)$/, 'رسم الخدمة لكل تذكرة · $1');
    pattern(/^Assign (\d+) seats?$/, 'تخصيص $1 مقعد');
    pattern(/^This removes the last seats of (.+)\. These sales sections will be removed\. Continue\?$/, 'سيؤدي هذا إلى إزالة آخر المقاعد من $1، وحذف أقسام البيع هذه. هل تريد المتابعة؟');
    pattern(/^(\d+) seats · (\d+) rows$/, 'عدد المقاعد $1 · عدد الصفوف $2');
    pattern(/^(\d+) seats · (\d+) rows · Table chairs keep their own numbering\.$/, 'عدد المقاعد $1 · عدد الصفوف $2 · تحتفظ كراسي الطاولات بترقيمها الخاص.');
    pattern(/^Remove (\d+) chairs?$/, 'إزالة $1 كرسي');
    pattern(/^Remove (\d+) seats\?$/, 'هل تريد إزالة $1 مقعد؟');
    pattern(/^Remove (\d+) seats and update (\d+) numbers and labels in these rows\?$/, 'هل تريد إزالة $1 مقعد وتحديث أرقام وتسميات $2 مقعد في هذه الصفوف؟');
    pattern(/^Number (\d+) seats?$/, 'ترقيم $1 مقعد');
    pattern(/^Use a range of (\d+) numbers\. Change From to calculate the end\.$/, 'استخدم نطاقًا يضم $1 رقمًا. غيّر حقل «من» لحساب النهاية.');
    pattern(/^Preview · (.+) Range shows the longest row\.$/, 'معاينة · $1\nيعرض النطاق أطول صف.');
    pattern(/^Preview · (.+) One position per row, then the next column\.$/, 'معاينة · $1\nموضع واحد في كل صف، ثم الانتقال إلى العمود التالي.');
    pattern(/^Preview · (.+)$/, 'معاينة · $1');
    pattern(/^Label (.+) is already in use\. Change the pattern or range\.$/, 'التسمية $1 مستخدمة بالفعل. غيّر النمط أو النطاق.');
    pattern(/^Number (\d+) is taken in row (.+)\.$/, 'الرقم $1 مستخدم في الصف $2.');
    pattern(/^· Position (\d+)$/, '· الموضع $1');
    pattern(/^(\d+) chairs with manual positions in this section\.$/, 'عدد الكراسي ذات المواضع اليدوية في هذا القسم $1.');
    pattern(/^(\d+) available$/, 'المتاح $1');
    pattern(/^Unavailable · (\d+)$/, 'غير متاح · $1');
    pattern(/^· Table · Pos (\d+)$/, '· طاولة · الموضع $1');
    pattern(/^· Block (\d+) · Pos (\d+)$/, '· المجموعة $1 · الموضع $2');
    pattern(/^Position (\d+) already belongs to (.+)\.$/, 'الموضع $1 مخصّص بالفعل للمقعد $2.');
    pattern(/^Legacy drawing · (\d+) linked chairs\. Verify membership before enabling\.$/, 'رسم قديم · عدد الكراسي المرتبطة $1. تحقّق من ارتباطها بالطاولة قبل التفعيل.');
    pattern(/^Apply to all (\d+) tables$/, 'تطبيق على كل الطاولات ($1)');
    pattern(/^Apply chair presence, sale and ticket settings to all (\d+) tables in (.+)\? This removes (\d+) chairs\.$/, 'هل تريد تطبيق إعدادات الكراسي والبيع والتذاكر على كل الطاولات ($1) في $2؟ سيؤدي هذا إلى إزالة $3 كرسي.');
    pattern(/^Apply chair presence, sale and ticket settings to all (\d+) tables in (.+)\? Verify any legacy chair links first\.$/, 'هل تريد تطبيق إعدادات الكراسي والبيع والتذاكر على كل الطاولات ($1) في $2؟ تحقّق أولًا من ارتباطات الكراسي القديمة.');
    pattern(/^Numbering · (\d+) tables$/, 'الترقيم · عدد الطاولات $1');
    pattern(/^Chair (\d+)$/, 'الكرسي $1');
    pattern(/^Duplicate table (.+) in this section\.$/, 'تكرّرت الطاولة $1 في هذا القسم.');
    pattern(/^Duplicate chair (.+) at the same table\.$/, 'تكرّر الكرسي $1 حول الطاولة نفسها.');
    pattern(/^Use a continuous range of (\d+) tables and positive chair numbers\.$/, 'استخدم نطاقًا متصلًا من $1 طاولة وأرقامًا موجبة للكراسي.');
    pattern(/^Reduce the size of (.+) to 600 px or less\.$/, 'قلّل حجم $1 إلى 600 بكسل أو أقل.');
    pattern(/^Shorten table label (.+)$/, 'اختصر تسمية الطاولة $1');
    pattern(/^(.+) already exists\. Change the starting table number\.$/, '$1 موجود بالفعل. غيّر رقم الطاولة الأولى.');
    pattern(/^Seat (.+) already exists\.$/, 'المقعد $1 موجود بالفعل.');

    // Dialog controls and validation messages from both builders.
    pattern(/^Parterre ([1-5])$/, 'الصالة $1');
    pattern(/^Balcony ([LR][12]) Front$/, 'مقدمة الجناح $1');
    pattern(/^Balcony ([LR][12]) Rear$/, 'خلفية الجناح $1');
    pattern(/^(.+) · Section type$/, (_, name) => 'نوع القسم · '+t(name));
    pattern(/^(.+) · Quantity$/, (_, name) => 'العدد · '+t(name));
    pattern(/^Auditorium ready · (\d+) numbered seats · (\d+) standing\. Review before saving\.$/, 'قاعة العرض جاهزة · المقاعد المرقّمة $1 · أماكن الوقوف $2. راجع المخطط قبل الحفظ.');
    pattern(/^Amphitheatre ready · (\d+) seats\. Review before saving\.$/, 'المسرح المدرّج جاهز · عدد المقاعد $1. راجع المخطط قبل الحفظ.');
    pattern(/^Amphitheatre ready · (\d+) places\. Review before saving\.$/, 'المسرح المدرّج جاهز · السعة $1. راجع المخطط قبل الحفظ.');
    pattern(/^Overhead plan of (\d+) sections facing the stage$/, 'مخطط علوي يضم $1 قسمًا مقابل المنصّة');
    pattern(/^Seating plan with stage, (\d+) aisles and (\d+) entrances$/, 'مخطط المقاعد والمنصّة · عدد الممرّات $1 · عدد المداخل $2');
    pattern(/^(\d+) rows? · (\d+) bands?$/, 'عدد الصفوف $1 · عدد النطاقات $2');
    pattern(/^Band (\d+)$/, 'النطاق $1');
    pattern(/^Remove band (\d+)$/, 'إزالة النطاق $1');
    pattern(/^Band (\d+) color$/, 'لون النطاق $1');
    pattern(/^Band (\d+) name$/, 'اسم النطاق $1');
    pattern(/^Band (\d+) rows$/, 'صفوف النطاق $1');
    pattern(/^Band (\d+) seats per row$/, 'مقاعد كل صف في النطاق $1');
    pattern(/^Band (\d+) capacity$/, 'سعة النطاق $1');
    pattern(/^Band (\d+) general admission capacity$/, 'سعة الدخول العام للنطاق $1');
    pattern(/^Band (\d+) row seat count$/, 'عدد مقاعد الصف في النطاق $1');
    pattern(/^Band (\d+) ticket type$/, 'نوع التذكرة في النطاق $1');
    pattern(/^Give band (\d+) a name\.$/, 'أدخل اسمًا للنطاق $1.');
    pattern(/^(.+) needs 1 to 30 rows\.$/, 'يجب أن يضم $1 من 1 إلى 30 صفًا.');
    pattern(/^Set seats per row in (.+) to a whole number from 0 to 5,000\.$/, 'أدخل عددًا صحيحًا من 0 إلى 5,000 لمقاعد كل صف في $1.');
    pattern(/^In Individual row counts, enter (\d+) whole numbers? for (.+), or clear the list\.$/, 'في «عدد المقاعد في كل صف»، أدخل $1 عددًا صحيحًا للنطاق $2 أو امسح القائمة.');
    pattern(/^Band (\d+) needs a name of up to 80 characters\.$/, 'أدخل اسمًا لا يتجاوز 80 حرفًا للنطاق $1.');
    pattern(/^Band (\d+) needs a six-digit hex color\.$/, 'أدخل رمز لون سداسي عشري من ست خانات للنطاق $1.');
    pattern(/^Band (\d+) must have numbered seats or general admission\.$/, 'اختر مقاعد مرقّمة أو دخولًا عامًا للنطاق $1.');
    pattern(/^Band (\d+) needs one seat count for each of its (\d+) rows\.$/, 'أدخل عدد المقاعد لكل صف في النطاق $1. عدد الصفوف $2.');
    pattern(/^Band (\d+) exceeds the 300-unit height limit\. Reduce the rise, first height or row count\.$/, 'يتجاوز ارتفاع النطاق $1 الحد الأقصى البالغ 300 وحدة. قلّل ارتفاع الدرجة أو الارتفاع الأول أو عدد الصفوف.');
    pattern(/^(.+) row (.+) has too little room between aisles\. Increase the radius or arc angle, or use fewer or narrower aisles\.$/, 'المساحة بين الممرات غير كافية في الصف $2 من $1. زد نصف القطر أو زاوية القوس أو قلّل عدد الممرّات أو عرضها.');
    pattern(/^(.+) row (.+) fits at most (\d+) seats\. Reduce the count or increase the radius or arc angle\.$/, 'يتّسع الصف $2 من $1 لعدد أقصاه $3 مقعد. قلّل العدد أو زد نصف القطر أو زاوية القوس.');
    pattern(/^(.+) has overlapping aisles\. Reduce their width or count\.$/, 'تتداخل الممرّات في $1. قلّل عرضها أو عددها.');
    pattern(/^(.+) (?:must be|needs) a whole number from (-?\d+) to ([\d,]+)\.$/, (_, field, min, max) =>
        'أدخل عددًا صحيحًا من ' + min + ' إلى ' + max + ' في حقل «' + t(field) + '».');
    pattern(/^(.+) has invalid tier settings\.$/, 'إعدادات التدرّج غير صالحة في $1.');
    pattern(/^(.+) has an invalid tier height or level\.$/, 'ارتفاع الدرجة أو مستواها غير صالح في $1.');
    pattern(/^(.+) needs 1–30 ascending terrace levels\.$/, 'يحتاج $1 إلى ما بين 1 و30 مستوى تصاعديًا.');
    pattern(/^(.+) needs an assignment block and position from 1 to 5,000 or two zeros to reset\.$/, 'أدخل رقم المجموعة والموضع من 1 إلى 5,000 للمقعد $1 أو أدخل صفرين لإعادة الضبط.');
    pattern(/^Seat (.+) needs a stand and a seated sales section\.$/, 'يحتاج المقعد $1 إلى مدرّج وقسم بيع بمقاعد.');
    pattern(/^Table (.+) has no matching section\.$/, 'لا يوجد قسم مطابق للطاولة $1.');
    pattern(/^Stand (.+) has no seats\.$/, 'لا توجد مقاعد في المدرّج $1.');
    pattern(/^Seat (.+) has no matching table in this section\.$/, 'لا توجد طاولة مطابقة للمقعد $1 في هذا القسم.');
    pattern(/^Table (.{1,8})$/, 'الطاولة $1');
})();
