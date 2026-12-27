package
{
	import flash.display.MovieClip;
	import flash.text.TextField;
	import flash.text.TextFormat;

	// What a field's text and its default format are after a script's edits,
	// selections and HTML. The placed fields, "plain" and "html", are of a
	// bold font, blue and 20 pixels, "html" with a layout of its own.
	public dynamic class DefaultFormatsMain extends MovieClip
	{
		private var _field:TextField;

		public function DefaultFormatsMain()
		{
			edits();
			selections();
			markup();
			placed("plain");
			placed("html");
			ranges();
		}

		private function edits():void
		{
			const edges:Array = [[0, 0], [0, 1], [1, 1], [1, 2], [2, 4], [4, 4], [0, 4]];
			for each (var edge:Array in edges)
			{
				for each (var text:String in ["x", ""])
				{
					four();
					_field.replaceText(edge[0], edge[1], text);
					show("replaceText " + edge + " '" + text + "'");
				}
			}

			four();
			_field.appendText("");
			show("appendText ''");
			same();
			_field.defaultTextFormat = size(66);
			_field.appendText("x");
			show("appendText 'x'");
			same();
		}

		private function selections():void
		{
			for each (var focused:Boolean in [false, true])
			{
				for each (var edge:Array in [[0, 0], [1, 1], [1, 2], [0, 4], [4, 4]])
				{
					const label:String = (focused ? "focused " : "") + edge;
					four();
					if (focused)
					{
						addChild(_field);
						stage.focus = _field;
					}

					_field.setSelection(edge[0], edge[1]);
					show(label);
					same();
					_field.replaceSelectedText("x");
					show("replaced");
					same();
				}
			}
		}

		private function markup():void
		{
			_field = new TextField();
			_field.defaultTextFormat = size(66);
			_field.textColor = 0xFF;
			_field.htmlText = "a";
			show("html");
			_field.appendText("b");
			_field.htmlText = "a";
			show("html after appendText");
			_field.defaultTextFormat = size(50);
			_field.htmlText = "a";
			show("html after defaultTextFormat");
			_field.setSelection(0, 0);
			_field.htmlText = "b";
			show("html after setSelection");
		}

		private function placed(name:String):void
		{
			const f:TextFormat = new TextFormat("Arial", 30, 0xFF0000, true, true, true, "http://x/", "_blank", "center", 5, 6, 7, 8);
			f.kerning = true;
			f.letterSpacing = 2;
			_field = this[name];
			tell(name);
			_field.defaultTextFormat = f;
			_field.htmlText = "a";
			tell("html");
			_field.appendText("b");
			_field.htmlText = "a";
			tell("html after appendText");
		}

		private function ranges():void
		{
			four();
			trace(_field.getTextFormat(2, 1).size, _field.getTextFormat(3, 2).size);
			_field.setTextFormat(size(9), 2, 1);
			show("setTextFormat 2,1");
			try
			{
				_field.getTextFormat(2, 0);
			}
			catch (e:RangeError)
			{
				trace(e.errorID);
			}
		}

		private function size(n:int):TextFormat
		{
			return new TextFormat(null, n);
		}

		/** A field of "ABCD", its characters of 20 to 23 pixels. */
		private function four():void
		{
			_field = new TextField();
			_field.type = "input";
			_field.text = "ABCD";
			for (var i:int = 0; i < 4; i++)
			{
				_field.setTextFormat(size(20 + i), i, i + 1);
			}
		}

		private function show(label:String):void
		{
			const sizes:Array = [];
			for (var i:int = 0; i < _field.length; i++)
			{
				sizes.push(_field.getTextFormat(i, i + 1).size);
			}

			trace(label + ": " + _field.text + " " + sizes + " " + _field.defaultTextFormat.size);
		}

		private function same():void
		{
			_field.setTextFormat(size(40));
			_field.text = _field.text;
			show("  same text");
		}

		private function tell(label:String):void
		{
			const f:TextFormat = _field.defaultTextFormat;
			trace(label, f.font, f.size, f.color, f.bold, f.italic, f.underline, f.url, f.target, f.align, f.leftMargin, f.rightMargin, f.indent, f.leading, f.kerning, f.letterSpacing);
		}
	}
}
