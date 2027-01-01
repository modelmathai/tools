# Compare the electricity that local models use

[Watt Check](https://github.com/JissinTom/watt-check) compares how much electricity models on your own computer use for the same amount of text.

```sh
git clone https://github.com/JissinTom/watt-check.git
cd watt-check
node watt-check.js example-runs.csv
```

The example file has made-up numbers. To get real ones with Ollama, use a model you have installed:

```sh
ollama run llama3.2:1b --verbose "Explain rain in 100 words"
```

It shows the tokens as "eval count" and the seconds as "eval duration". Read the watts from a plug-in power meter while the model is answering, and put all three in your own file.
