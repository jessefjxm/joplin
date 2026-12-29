/* Joplin local mod: native note-list context-menu icons.
   Called from the patched NoteListUtils.makeContextMenu before popup. */
;(() => {
  'use strict';
  const data = {
  "window-restore": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABDUlEQVR4nO2VLY7CQBiGHya1SEL2DmA4A8mKEShcBeeoWsycAzEOtWIUd1izdRwAg9sDzKbJiIafzk9biuiTjOn3877z9UsLIyMDMwlNlHmxAg7AIqbOYYES2BmtfuoBEdGkEl8miONqlq4HqQYWCcLeHiKiOOXm3h5ZRPE+MO8D2ADzJEddIPNiChyBz9uY0WrSOAHZ0bYDW+Dsm4Toa9uNVn/At69A9LztF19i9uBZ/eYzo9U1RFHmxRo4PejRiGgKhoo7YnLDDLyCrCko86La6l4RfQuMBm6wQ7+Css3PqA31T/TrDBitvoDqPEUwMOIdDdgO+to2BsoODJRtDOyA38RJWFd7t+0jb8s/0lIz8cX+zXQAAAAASUVORK5CYII=",
  "pen": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABN0lEQVR4nO2UsUoEMRCGvwuCnY3XiTb2PoC1hRjwBYyFYKelFqaVS6PXqa0i8RECFmLpGwg2VqKdD2AjkuLgXJPd2zOJFvvDNsOw38fM7EKXLn+cXo6XSqV3gWPgEzhy1lwXE5BKHwAnlfK+s+Y81C8KwH3OpNJ7WScgle4DT8B8TduOs+Yq+QSk0lvAB7AGvNe0DqsFkWjsFrgFnhskZqXSIpmA/L7z1QkkBs4a/2X8/gZk/OAegHVgGbgbu4lTZ81htbmXGB6TuAzBpxKYAF6VmHPWvMaaRCb46Ca26+CtBFrCRzu/aGoSGeHBnbcWkBnhjQK54bUCJeBRgVJwnx//Aan0BuBKwH1CE1gpBY8JLJWCxwQWS8GnFUgGjwkslIL7zARq98Am8Aa8jD2PzpqblPAu/yJfq/N62wZep58AAAAASUVORK5CYII=",
  "tags": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAByUlEQVR4nO2Uv08UQRiGn90GOukMIcFESbAAQvgHQBMCZhq4egoTKiqop7BcSkrotNjWaLMoFf4FNjaCQnH+oqQhgQozybeX4Zx1Z5a90Nxb7Mz3XrLvc983szDUUPesxD6UNgvAG2Cm9Gr0Fdgs8uyT0mYSOAIeu34oQCqrDZ8NDLd6CnxQ2qwUedYFloAz148FmCFeo8B7gfgBLAKnrh8DkDjeZ2AOGAO2gZtAiJ/Sie8xEIl9KG3ckLkiz76UhdLmLdCpec8VsFbk2aHSZgKwZ2DK9es64KpbU9d14peM41tIJ1KP97LcKG0eAOsBAP0Qv2UcJ3UQiWcEdv9O/rkNf0Sc3HGMyxWdrhpHWgHVkQMYG97fiT/AM+C4qhNpg4AmEM+Bcx9EOiAAF2JJzsSrfn/QAGXYnuwPfH4qhp3RoPRQ1kufn0qxCVwPCGBf1nmfn5SV0mbVzgYYaTH8NbAhe3v9ll2/yLOb3hko8uyjvactdqIXAuz6wm1x6xC2CNELUdrY8C1f+D8ALUH0h29XhXsB7ggRFV4J0BAiOvy/AJEQjcJrAQIhGocHAdRA3Ck8GMCBeCGf7Qtgxwl/Ir/d8kPfPRT3qb9IPP7x4HPKKAAAAABJRU5ErkJggg==",
  "exchange-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA80lEQVR4nO2U0QnCMBRFb4MrKPjvFIIO0KyQMRRtfoo/saBjZIV0AAWXcQilEkHa2ETpa6Hk/BTSR+8hfVwgEomMFS7kggu58s0xQocbgAsXcjeUwNQ+izYJhn74KpHUD7iQBkBKJLI1Wp19N5CCjrx+wBxDJaHAwfsLuoIL+agdZUarYqglzFzhQQJVmVSl8kfo3RdeMfGE7wEc7cdmPwosAcyNVte2oSQg/IXRimRfWEg4JYkjfAPgRJRXGq247wZy0NEoORZSFh3SKLnENcWFzACoz7Nel9BoVS2gpAgMEnBIvEulc1jbSyuxtqUSiYyTJ45XQEmbFj4PAAAAAElFTkSuQmCC",
  "folder": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAqUlEQVR4nO2RsQ3CMBBFn10xTGhYgsINA7jIHB4gc1BkAJoULEGDh6EzsuQChQQsYWMk7pXf8t3TfRAE4d9R88BYtwOOQLf0nrgBh2kczp8K6IUsLt++WB7ZACdj3b6GQJf5t4iEmgfGukB54kwP9NM4XN5doAYq1RrrpYXAar2a76JaCzyhaYwWAaSCxuhfFAgV94UcAV9RwOcI9MC18CVCmhlnC4LAI3csZBtiO6uM4gAAAABJRU5ErkJggg==",
  "copy": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA6ElEQVR4nO2VPQoCMRBG3wZBxNOIvSA2YhAsLXKSFNrlGFYpLAWJreKdLGxUFiwk7l9WJQh5TWDyZeaDmTCQSEQmCxFLpR0wq9I4azKp9AoYAEtnzbVKL0IM1BX38i6AnVS6+00DoUzrTAh+T25iW3bZKQpKpcfA6GVGTs6aU0BRX3sLMgDsgX5N0kKk0jNnzaGpvlMS94uH4KTS70FrslgzUIkgMiIZILUgMiIZILWgGb3neaEdl9Bl5DORSuftmntrugl34PypgSGwAdbOmiNfJCsKSqVz160oW7t/9wsOLfO1fZcgGg9Phi56Dqf/WAAAAABJRU5ErkJggg==",

  "image-off": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABZElEQVR4nO2Wu07DMBhGT6xK7IiHYCgLCws7SBm4zBkQEu+AwsDmp0CCwQ/AYnF7ApgQ9BlgQGImU5FRUoXUTX5y8ULPktj+4/PViZPCkv9EnKTTap8KLa+GUCHlvrYKLXdYo6PiPPJcsAlcAWPfeFfKcsfIU+PkGwzDa7VDeYrcLy/zBFwDnz0EGEsCRKXzE2v0ljX6AFgHXjoGmLulqqb40Rp9UTSs0R/AKT2jasbePX1vIQNsx0m6Wuk7/MPcmaRoVDO2BjzESXqWr4Z7DlLpVouTdDd/eFfqalXDXO6dcAM8A+cNgWfy/HgL7DethEKGm+QYuJfIS+0iRKcAGbBnjb50R+BOIq+EaB0gy+U/Umv0F7AjlUtQDeMzueTD0nsAO7C8McDQcodvWzlZtEhcF0qA6C/ZhOGYSAIc+b7bHZnmc7q5fxGFvueNKxAHlM8FCC2fC+B5lw8qX0jLLbaENnwDNNd/rpYKhvoAAAAASUVORK5CYII=",
  "trash-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA90lEQVR4nO2WvQrCMBRGj8F3cKijoOij9BW6iJP4Bl3UpbubIDp1d+qbiBbRTcXdXSXQoYRWTY1/mLPd3i/3fuSSpGCxfJiSjtj1fKnvANWM9A6YRmFw0alZ1hEDbWByI38GZk/vgOv5K6CBOZZRGLSyEiJngcnmkmZeQuR8Xxs2EPNzp8D1/AHQN9BjGIWBrKU1grchfslAF+il4g3gANsbGqMGYnmeU/E+CoNDcgPmaYwaeAniNWWtgccRfBhhDfDvIyhraOvK6+m4nl9R/g9VzVMGzko8VuIacLyjyarz8AgWmGFR1MAcGAGngo1PyXpZx/K9XAF0Hiw5hA7bmgAAAABJRU5ErkJggg==",
  "link": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAC5klEQVR4nO2WSWhVMRSGvz7rgLYqohXFARxK61QoWBAUx0oxCM4DZqug0I3iJogLCxEE3biw1G6EFAecQIJWUVERFVGoKGoVN86I4tQ6DwRSiOH2+vqs6KL/5t17zrnn/1/OOUmgC134x8jrjCRCqhnAamAqMBhoAW4DR4Baa3TLXxEgpOoN1AMrU8KeAEus0Zc6VYCQqi9wApiSRfgnYLY1+mKnCBBS9QdOApMj10e/9AXA2Mj33Nms0e9CYyYH8gHA6QTy3UCRNbrcGl0MTAeeBX7XG9VxvkwHyfsAp4DyyLXZGr0m/HfW6POu9lHcgj8SANQmkG+wRtckBfua3w9MxTkLEFJNAlYFph/AOmv0DiHVQCHVsHY+/RY898xZALA0atpt1uhdQqoyoAm4I6RaFokeAowJTI86JEBIlefr7jA+cu8UUvUAjgNDARfXIKSqDGOAbsH7mZgjP4XcfbjP13w04DadEC/9uBVG+eqFVCXAfGBx4PvuBf1+BYRUbqn3+C4e5Xe8p1HYHGv0K6ACeBzYRwCLgBdR/FZr9M2sBABbooar8LMfolZIVWqNdhvP2sg3C7gSvDe4UU0iyosNQqoJvqlCccuBY8BdYHhgfw+MBFqBD4G90RpdJaR6AFwDVlijw2lI7YHqiPyQNfqAF+dOPBs01lsvoijK0Xb6TXTirNFuZBORSbC55WvD13D7tEY3+tK0+lNunjX6c8IWe8vHt6SRtycg3FCardG/NJ81ej/gurzMGt0kpHL13xiEOMKDZIn8BNsXoFeKQCfiofsVUq0HtkduY42+ka2ATIKtOXguEVIlnvdCqk0J5NcTJqLDAo5G74eFVNMC4kIhVR1Qk0BemXb9ynYM+wH3gEGRy42gSz4uKFEbrgJzrdGvO0KeKMCLmOlmGeieRY7LQJU1+g05IJNktEafdcvpr1Fp2OvvejmRO6TeCYVUBb6pFgKl/kByoi4Addboc7kSd+G/wU/WSd+pWAB1rQAAAABJRU5ErkJggg==",
  "external-link-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABmElEQVR4nO2VuUpEMRSGv4lTu7yBoKC4NO72bhiwtbkub2B/C9EmvW9gEbGzkQguD+DeKAqCYGnn0ljpSJh7QYbM3YyoMH8VTpLz/Sc5IdBQQ7+sks9kMgjbgDOgo86SPaOV/BoQPg0ALUB7wvxsbUD4pButHoAl4CPrnnJtQAbhALAJ9CVc0TuwYLTadpjYkkHYCawVMkAV3p+yrwnock1EBayQUcIRs5WnyR7xnQM+CBwBthkpegKleGC0yvxKIvhhDfwJ2ABW6/WbyApIgQ85KrfwCaPVOrAY9c29dwMyCIejyltr4JNGq8u4MQHbmHZt6hVklgzCEeAgev+xniP4heOJ4u0EZA54kkRB+KgD/gJMGa3O8+QSBeBjCXD7D/BjBmQVvg80O+CneeG5DMggHHfAX4HponCrPK9gpw78pI7hW6AbuDFa9fq4gjMH/DhhvYVb9SQlFTkMzAO7wCMwkwL3fwVGqzdgDs8SvhP+OwNlR6wSf8kyCO34u6rkPYFrD9DM+YQjtgxcpTnPoEqUx+Zr6O/qE49weVuzhl9AAAAAAElFTkSuQmCC",
  "file-export": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABNElEQVR4nO2VLUsFQRRAzw4bXrD4G/wRVhVB8WYRYcILBqN5iloGm9EmhgGNliv4K1QwKQgGg0VMgkl5YWV5qG93dtZBeCfNwv04zM7cgSlTMlNUC7FOgbUGOfsa/J5Y9wJsavCXXQRMbd2keZ1Z4FysW0klEMOgq4SJTUwlYRIIdJIwiQQqidO2SWVsNw3+6wZ1wUTkLIp1M/QwBz5SFGy7M4bMmD6Li3VnYt16NgFgAxhJDHMJVD2OxbptMp6BAjgS63a6zoE5Df7ht4AJt+lQrBto8AdRO6ATmjdkS6wrYufACfDYotnu2PcdsKTBP8X+gmGbQSTW1QVugWUN/jnHIbwCFsabj4h+jBryDlwDqxr863cBZc8C88C9Bv/2U0DZZ3cN/uZfPUYXCeqlqDGFP+UTZilS99TDGQwAAAAASUVORK5CYII=",
  "lock": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABTElEQVR4nO2Tr0sEQRSAv12tdwjeH6DBpHhFk8k8FhVMgx4Gq+b5A+aiCharDBcENU20GgSDuv+AdsVglZWFFZbh1ps9R/bCfmV4j/fefMwPaGiomahqg5BqG9gDVoFZ4A24By6s0Vf/JiCk6gCXwPovZbfAjjX6PaiAkKoN3AGLHuVPwJo1+tNnduxTBJwO2fwDeMjXIsvAiedcRgoIqeaBXSetgI41eiVb87hIT0g15yMw7VGz4YieW6P7P4E1+gvo5xse5OmpvO8sxBUsOPGgpG4wom9sgZYTv5bUvThxO5RA5DNo3L6YmomGJYVUWX4TWAK2gK7zJd2vlzEDHBbiR+AaSIAba3Ra5RccO8OKlOVdugXxTPqoyhXsE5bSebHny/8rrYl9hHEjQHMFNRNPqkAaeJ+0qkASWCCpKtADngOcRJrPyeY1TCbfhPdALDf8JOsAAAAASUVORK5CYII=",
  "folder-open": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABPklEQVR4nO2VL0sEQRjGf7dssFi9bDGtIBr8CBfWoH2jwSCKYHEPFQ0TbCIWBRWZD2DwDRaxGDyTzc9wJrUICiuDezAc59xxziDo/tLDOzv7PLzzDyoqKv47tY5Is3waOAMSu97FGzAvWl35ChBZ2phPOswNI8BFmuWNEAGSAed4DVHriDTLC/zyCpwAa6JVMUgHfDMKrAILro8iwpP8doDINRj3mfwIXANPPwhwM0yAd2BZtDoiMPE39XXgOM3yHWAJGPPoKaLVnCtACzgod/AW/plybZACWAHqwC5h2HQFOBet7oC98hz7plVe+T1vwhdgAhgHbvu8CcNgujsrWt3bxdjSpuVt4DKAueG029xgL8E+sAjMBDB/BjZ6DUSW/gDMsQtBU7RqOwPI14v14NnYmG6LVoee/1tR8Yf4BNU4RiLYGt5VAAAAAElFTkSuQmCC",
  "file-alt": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA3UlEQVR4nO2WPQoCMRCFn2ELCxvBW3gKK8FpbYRp12ZvMJU2OYS2ASvBJsKW3mHP4RUUC8Eqm10yBCSvzcu8jxnyAxQVZdYktEgsHsAmos7RO3sglieAnXe2jQUwPesx4b+aA7gRyzoVwBhNh0CYUREJIYwSQDSEUQT4QlxChiplmnc2eKo0O7AilpnGPfCCcmcMMsvkBqgG+s/e2X3IQCwnALUWQE0s0cU1ADoA1x7PFsBSC+DxefVCBmJZaAI0xNIM3JMUoCsjoMQjMCmLFYC/HME9QUb0F70IOfQGX+w0WRulGpMAAAAASUVORK5CYII=",
  "check-square": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABM0lEQVR4nO2UoU7FMBSGv9vg7hvwAKh7DQ+AIiGhCl9xPQhIUHuAWoIgWETNdQiKIxDMEgSGvQlgGWkykmWsoU3LnenndnL6///OdgqFQmFiZmNFqapd4AZY+HoCaYEGWFmjX8cahOegM18mmtOdX3Z6xARYJBoH6wlPPfXNg/UEEyP+QfMFuJwqQA3sW6NPgfNNB6iBA2v0e/e8Br42FaDum0tVbQMPIfoiQPwDOAKuI8wfgZ2Q5FsBN5m0Rj8Dt1JVbqTHucwdIqbHGn0CXOUyDwngLpA7qaq9QYizHOY/Br+QqnKj7/MJHHafYtgbZG6NnqVswRy4708ixjzXGs77IXKYxwboh3A33VOqueOvNfSFuCATwlMf/oSptLEBmswBmtgAK+AtwyTaTsfpFQqM8Q3s0l/1i+dFNQAAAABJRU5ErkJggg==",
  "file-code": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABwElEQVR4nO2Wz0sVQRzAP27vEJagINoPBKGDeFAkhS5GNyO/EXUMvtBVeBdBRZiTD2oU6aJgh+giDHi0oBGiQ5TStYsXD/UHeOgQdYiIYmAFeci+fe7se5f3Oezs7ndmvh/Yme8sdOjQZrqygqLGA7M55ql5Z1dEzXfgsXf2XV6BpEE8T/LT9AGvRc3dWALn4WIzEsm5UkSUSEoSyC2RlChwIrGT1aESKdGlcPHOZu6qMgXmRE1of50VDFu0bIHLwGJGfKVda6AhCcX5AKwDx+0S2PLOLgOHrRL4cur+D/Be1PQAt+tipQi8ACaBZ+nzvnf2BzADbHtnb2YtuKICq97ZKtAL3EnfhdMycB+4JWqueWdrwDzwL6bAc++sETWh4OwD0ycCoiYUn3vAGPBZ1Ax4ZzeApZgCj0TNsHc2FJpN4C/w1Tt7BEwBg2m/V97Z4yABaEyBG8CBqBn1zr4EFoC3aUzSds07+1TUDAGfgImYAoHrYWJR8xCo1n3/wBNR8yCIAiPkpEJz9AO7wE/go6i5AoSVH7gKvGlVIfqW1v/wy9b0CRjjMBpPS+9vCpIUGHsB6C5bYK9ogkhzdKA0/gM11m4T5yFHXAAAAABJRU5ErkJggg==",
  "share": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABxklEQVR4nO2VPWgUQRiGnyxnEUklaBpBtAjYSEiRH4gQQVQYQdSACIMkpPGKVHZTRNNMnS6tyleIsZ0QSeBQELUQgsVBCoNNCpMiIdoYEiIjIxzLbnY32TubfWCZnXdmvu+d3fmBioqKklDaDCptuouOi0pKPgl8Br4obS523ABwIZSXgU9Km6FOG2jlHNBQ2tzjPxnw+LWwoLR5QgZdFERp0wNcAnqBM8Bp4L5vShkyD0w7sQfHMqC0OQXcCQnGwv8uanwReODE/sptQGnj2+rATJjtSVkFbjuxG61i7YhZL4SZl0U/sBJ2SuYinCs5+T9+xoUoLihtrgCP25C8AdzINABMFNyeh8B+Rp+XwE0ndifeUEvofP2IQGvAG3/aAd+AjfBZn4YniWdO7GxawFqCdj5B887rTuyrpCBKmyR5D5hyYiUteZoBf9DEeejELpGfbeCuE/suq2OUoP2I1ZsFk68DI3mSpxn4EKt/zRGnGcqPwLAT69cKxzXwIlb/nRXEiX0d7odRJ3aLAnQliUqb98DVUH3rxN6iTUQp+iNgN7wPtCt5qgEn9jswDvjb66zSpq+jBjxO7DJwDXgObP4VKyoonz/GJGydNpSYfgAAAABJRU5ErkJggg==",
  "file-pdf": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABd0lEQVR4nO3WsWvVUBjG4achpQXBUmkRHFzddOjsZlFI6SSoEPofFAo6ZaoO2RycuihUDDg4tCgRdBZ0ErVboUvBgkuhKDp0UApHuINebtITstwXkgzvl/P+8p1zwmGssXrWxP+MLC9SfMDCCOM8qqtyLcuLQ9ypq/LNqADJEO/8iOGDmsV2lhfXYwBMaKfpJhBJy5BoEElHACNDJB0C/IV4PqwgjRR05uRWV2XjdZNGAsizvPiBo3+ZdVWudw0wjbUh/noXa2AD83h2ijGcBuAd7uFFXwBz4Vd9ti+Ay3VVbuNKXwDnwnOvL4CNLC9W8CRMRSulLd/7hAO8DTthEXfxE5O4gatdduABVvEUu/hVV+X9sCO+YhnHXQAc42FdlVso8BI3sZ/lxatwfngfAE46EXUKDnAbO1leXMQXzAz4F7DU8IM0AbiFKXwPrR4Mb62kQe0lfMYmromktEHt43BFVTLE+x07rCnAN3yMkPE6whhj6Ux/ABHYS+mPmhayAAAAAElFTkSuQmCC",
  "undo": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACT0lEQVR4nO2WT4hNURzHP/OMmrCwmPFfKH9KzZYsLZCOKUSik6yYDZlIOQsLcRIrSpiN6KCUxahfFKUsiLCx0BhJjUwkJSWkeTq9++rM7dz37nvveiXzrVv3nPvr9/uc3/nd3zkwqf9dHekJpU03MAMYB0bF2fLfBOiMzI0CXcn7DuBmBHI2sASYD3jAD8AbcfZzEQBdwfu0IKjPSj+wDVgVyd640uYJcAMYFGd/5gEo5TFS2uwBRoAzwOrY1iW+1gDngGGlTV8RACWlzUXgMjCH/FoEDCltTKsAJ4B9qbm7wG5gRVKsM4FeYAB4Fdj5LJ1U2hxr9C8oZ9gOA3vF2YdZzpQ2U4ADwOmgvry/7eLsrVYAngEbxNkvNRYT+tgI3A4gxoCl4uz3ZgFi6hdnL0W/VPzsTwqyqqPi7Kmm/oIMzaW2zgMvg/GumFEpMpc3A75TZkqc9d8Hg6lepc2CPI2oD+ipE9xD3ssBeT81Xg68rwkgzgrFaUIwYFaRNdCMyu0GWJgaj7UbYF1q9SNtA1CVrhi28efibFszMACsDMbXWjmOe5Q20/NGVtpsBcKu9w64ELPtyOHM/7sPgB/ATnH2aQ3bqcAR4HiwON+QNomzdxoGUJWr1wtgXlBIQ8B14DHwKbk1LQbWJzcmf1ULdVCcPZsVo7MWAOBPr7cBgAfenDz19Bs4JM6GB1JjNSDOfgPWAhb4RX699hmpF9yrbg1UpbTxTeUwsCXSYKorfgRcBa6Is35MYQChlDbLkn3vTrbpo7+OibNfJxhO6l/QH6Hrn1JnYLTEAAAAAElFTkSuQmCC",
  "times": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABVElEQVR4nO2UPUoEMRhAn6MH0DMI9iJiIdi42gRFCwthWFCs7GznAHMAEaxUkIBgJUoafxrBQkTsRcEbaGOnq0QyzbjJt0MWLMzrdpKd93b5EkgkEv+dAWmDyotRYAk4M7p8FPZmQA58AEdGl19RASovxoErYAR4A1pGl/cB+QHQdo/2gQ0pIhMCj53cMgxcqryY6EFuWQdWhfcjBQzVPv+K8Mh932+8YQW4cOJ6RAt4CMgPAd2PIZwEzmsRuJm4BhY98jWjy050gBBBjNwizcAPRpd3wLz71X2TW3r6BypUXkwBN8Bgl+VTYLmJ3JI1kNu9mx65ZQaw9wZ9D1Dho4Z0T0QFqLD8MzYii5DbgZvuMpiNIjJhfScgt9N+6zkdVcRYbEA7IO8IR9RGLMQG7IXkFZ6IV+AkNmAL2Abegd3QJeMi5oAX4AmYNbp8lgISiQR/zTcnsXyeDxfaagAAAABJRU5ErkJggg==",
  "book": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABD0lEQVR4nO2VMW7CMBSGP6wIAYfgAj0ACwPdUH0D5CtwAcPAghcm7hD1BqFbty7MHKDqIVqJSlUVKYOFMOQR0wz1J0V6ee/F7/d7kQ2JRMt0QgFt7ABYADNgCKgGdXZF7vS5QHah+CswIg5PoYAK+BcRi19EBfxl22lTwLBtAeqvBGTC/G6Ru+9rSdrYNWDvIWCljb0qAJjUXTATCqi1KwmZMD+NwMYegYq9YBIgRdEy6r8IeGtyEC2BTZG7o6SiNvYBOFSvL9IO/Hj2Vlq8oufZX1IBH54918Z2bxDgF+1LR/DsXTyufLRpdAhOgfKKrt2BNbAnHuNQQJ1zFrn7BB6r3b+f/BO3sGv4fYK78QvdDTWyfC4DNgAAAABJRU5ErkJggg==",
  "clipboard": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA8UlEQVR4nO2TMQ6CQBBFnxssuIclNpZW9FyBAo7h2mgh15CCK3ANGym9B4UFhmRMDEHNLptAsS/ZkGV3/nxmBvB4ZmZlE5Skeg2cgFxeXft9XRVPU63AxgBwBg5AK3stz6OpkLI0kEvyjaz2oxruWpCkegeUQDRy922g5wGEg/MOaICsroqbbQVKYPvFaCiJx5IjMVvRsJ6B6M/5WGIjjeBP8PDLi7oqfg5akurLx1COaRgZGBInqe5/v1/EGBCYXAb2spyhXIp5AzYoZkZ5A/gWzIzyBlh4CzoHObopBhoHBpopBjLgblmJTmJ7Dc9yeQGHmCh/llUzIAAAAABJRU5ErkJggg==",
  "cut": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB20lEQVR4nO2WPUsdQRSGH1dtRNJYGQMWabWNhQhRAoILFhISPxardEF/wN5oo3fqWIuFcfJJSCODnVgJWqaOhRBNCFgJFiaCHJyFZd3Z3BkRC+/T3GHO3HnfPXtmz0CTJvedFlcgTtIOoAZMAz3AEfABqButzqo2jZO0DegD5Pe70ercy0B8Jb4NDJSE94ARl4k4SUeBNWtaOAFeG60+l62PHMZqDnHsfM0hPgFs5sSFLmDJsRcuA5L2jDfAA2DREc/EnwPylO2F0E9gzNdAT268YrQ6Bd7m5h4WxF8AH+07L4oPG61++Bo4yo3n4iTtBOZzc4c58UlbnN7igqsI60Ba8b9fwBDwBNgAWkPEhaLrDDHwzAqU0Q3s2gILFhca/Q48skLO9SHilQZKDM0A7yrqxltccG12DaPVe2C1YskrX3HBNwPrJe88n4GnRquD2+oFbQ3WgJeJloBekPGn4hQ0bCIK6AXCb2AQmAUuCjE5MTtxkj6+iYHp//SCUyk4o5V8AZObmIgCe0FvNjBafbKG/4WYiAJ7wXF+sdHqCzAVYiJyzEtqM5SkHFh2xDMTX4GXwN8SE1u+BurAviO2Z+PXMFp9A8YLGZIb0cJd3An77RGtvBM2acJdcwnzGKiT13+ReAAAAABJRU5ErkJggg==",
  "file-image": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABb0lEQVR4nO2Vu0oDQRSGP5cggoLY2/ggXjrBBSEkCMJqJ/gANk6lzZS+gI3FAQsbLxzFSoLPoY8gWqhEQeVIIkvQuJvMRJD8xe4czuz838zOmYGhhvpjjXRLpplTYKnAOLsqfifN3B2wquIviwIkv+SLmOc1BRynmVsMBdCLxspAJD1ZBIRIIgEUhkgiArQhDrt1qAQyGreHiu9aVTEBNtPM2fvxu6SVaAiAB6t34BZYA2q53ASw1eXbIAAbKv7IGmnmToErYJ4+lZToe91uqPh3oNGveVmA2Y54LgRApUTf/TRz08ANsA4sdOSbthmBKrAcYwUmgT3gpGMDts2rKv4AqNsBFAPgJ70YkIq/sEDFvwIrwDMRABqtEnzKmddVvF3bX2pBvIUGaFgFqnhpXdP3NlMVf1ZqCn0A1FT850mn4g1mRsXbfmBQAM18oOJtBQZahi7NnP3zohoNDbBNBCUxBv1XAOcBPEKMMRTR9AEVFF8vKq/zPAAAAABJRU5ErkJggg==",
  "paste": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABUUlEQVR4nO2WP0oEMRSHvx2mEFZsPIS3UNbGIgh7gPQKgrudkEKmSmOzeoaArbBEWEGE6byBZxBshEWslGFHkHHnT0KcEZkPhsDLS96PzC/kQU9PxwyaJgqp9oArYAd4Ak6t0emvCBBSjYDdb/PZOAW2gBdgG3gFZsBHnpONqTX6wUVAXBKfA8M18Utr9FRIlRWeAOeF+SWw6SIgKomvK94E53WxY/5ESCXzXxCEyGNNsOIZrifwDBwBC2v0WwgBg3VBIdWXs4uMgXvguMxs1uhESJXdoHdr9GPoE7gDToCLipwE2AfOhFRja/QimAfs6tibXrMN4EZIdRBMgAe1IiKfXT1EXIfyQC1CqmFmxNwLtcSEZy6k+vFI5aJaETDKvyJJVx6oJKJjor8qYNmWgLgkfljoiNoVYFdtlVNr9e88UEXZU92agNTDpLcedXpohU+CbEqUPDNl0QAAAABJRU5ErkJggg==",
  "redo": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAACaElEQVR4nO2WT4hPURTHP7/nN4qQUf4sZiehlFgoP02hpNzYKBauksjKQkJurOhuxp/JZsbCRpeVErkbks0oKzs2kwlZ+JNS8m8YdOq+uvO893vv/Wp+kvnWq3fuPe+c733n3HMOTON/R2OqHShtNgPzgG/AXe/sRLzf7MCgGFsJLAbmAh+AUXm8s78yur3A/WhpPfCoNgGlTQLsAfYB/UBPjtpbpc0NYNA7K4QE4xmdZu0QKG1awGVgVRWywekgcAb4BExEfvq9syOxclLifD/woIZzwUzgOCCOFgFf2iknbZwfAK4EgynGgBPAWmABMAtYCmwHroYTp1gNPAQm5UUWzQLnm4ChaOkncBoY8M5+z6iPheeO0sYAF4BdYU/IUYuA0qYnxDzdkxju9M7eKjKitOkL1+y9d3a30uYZcLLMeS4B4CCwLJKPlThvhV+dyj+Aj1REkrO2N3p/AlwqsTE751C9HRFQ2iwE1kVLw9nKlQP59VXxtSwEyzOk7lUwOhKuaV5xijHunX1aRmBJRn5V5j2UXwlVR0j4y0gy8puM3NdtAqOZyrWlqwS8s6+Bx9HSIaXNjK4RCLiWvoTsPkyXCQwBLyP5nNJmR1WDSps5Spv5VfUbBUYUcDsiKMXoFHA+pxnF320ArofmtdE7+6IjAgKlzVE5PZMhXW9YZjtAjH8Oo5mMWjq05RTPgTXeWRnZCtFot6m0OSItGOgkEWWQ2ead/aP8Vi5E3tmLwNZwPatCesNZucJlzgWVxnKlTTMMpNIpWwVtXBL3poTNO1tawmsRiBEyfEWIvbTid5IP0SQ8jX8LvwHN86ZNoBVfTQAAAABJRU5ErkJggg==",
  "robot": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAB2UlEQVR4nO2WP2gUQRTGf3ceJDbmJJXRIo0pEws7kQhXpJgoWqWZ5rzYWKSwsBgIeCBT2okgp9UUFgch4EBaEVvR9oiIhSgJIXiFIviPRyawHHN7u7nNBeE+mGHefjvfezvz7r2DMcYYAkqb0zKG0SgP4fwS8BX4orSZH3kAwDJwBpgCbpxEAJU+65EFUAhKaaTSZhpYBeaAUz205MBCWL8H3vXwv4EO0PLO7uUOQGlzEXgFnGM4fAYWvbMf8l7B0wKcC84HrewnoLSRzN4fdEU58Beoeme7WU+gWqBzgtbZGFFO2VA0opoVmZQ2l4E6MOGdlayP4TlwD7gKbER++7+AW8Br4BFwOyaitGkBP4Fn3tm3hyewCdwFGilfcN87+807+xLYivBbwsk78m6KTiP42kxewQyDMdlnnZXvxQWZ8pTQJ0qbdeAKUIvwNaWNfNkb4GFW0UqOAK6HkZZkj/nfekF5HAAH2M5wEnXvbElGsJsJuykPErbUlEHoJJNwCViRQpSy4abSZjZhX1PaPDhcy5SwpVX3QzMUohdi9GtG4ugjxWLWO/spaxLuAH8KdC5auzGiHHvonf0OtAsMoB00cxWiO8CP0GDk3+9R0A2Na+2I+8fg2PEPBzlvVfXc/IoAAAAASUVORK5CYII=",
  "save": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAABMUlEQVR4nO2Wr04DQRCHvzYVGFBFlQcgUAyGJpg6SBbBA6zAIrH7AOursIh9gAo2BIcjxXIQHgAHBhTuyJJtc6J33dv+I+19bie/m/llZrJ7UFGx7tTGBYVUh8AN0M7TFPAGXFqjH0LE9Zy4K34QUdyxC9wJqU6mMdBmOjaAfoiJ2rigkCrNHLet0Z8hVYVU+0CSCf0A59bo+7IdGBFa3GtfcjrRjTYwA5yJ62UaGC7mUg0QbUBI1ZykidEOaQRoPoRUzIv63DKvuoFH4AjYBDrAINZAI+Kbd+DUGv3tzwN/5bpLqLWIDtxmiv9hjf5y8bXZgTMhlZv9CCHVlosvagd2/Ht/BbwCe0AvZv5FBtIJPyPHwFOJOtnnPWgECbMlKWvgAnguch5I6vO4fBUV/5NfHcBDsIUC4nYAAAAASUVORK5CYII=",
  "universal-access": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAADWElEQVR4nO2WW4hWVRTHfzPOjC/qg415A6WGdNBGBFGiRByjdDraGPbicHrwQR9UEG8PHe2i0pEgkaKi20MPp5uRNDC7wbx2EUIRxBE1RSHNclJDdCJvWKzx/8HmeM7xm0Gph/nD9+1z2Wev/9prrf/a0Ic+/Meo6OkHQRiNBJ4CRgNDgRvAOeBnYLtL4iv3hUAQRrOBl4HJBdOuA98AL7kkPnxPCARh9CDwGTBDj04AbUCHPK8BhgFPAE1ALXALeBtY6ZL4Zq8JBGHUIGOjgCPmGTAAeBaY5IXgd+A7oBUYo3mDgZ3A8y6JL/WYQHA71vuB4cCnwBfAZuDhu2zaHmAd8BbQIBKz8naiMsd4tbwx4x8BPwFbU8btvg6YAhz1nk8HvgRWK0xPApvy2FbmPF+kLd4rj94E+qXmrHBJfMolse3S66l3lgefAMuBP4GlQRg9WhaBIIz6K4aWSK8C7+aEqjspgzCyd40Z7x/Q9xtkx8Y7UJFBYBbQrhBYxq9SjS8AJqgMxwMPAceBQUo4m3sI2CevnXbtOeBDzatN60RVBqlnNH4tDwwDZWSLS+L3szzxHLCKmemFrFkOvSAB23o3AvUaT0vtDCNUjmbgpDxtcUl8Vc8mKg9sNN3wMRV4QwTGpo1VZRAwUSlCnX4+rFqezpk/XIKVuXZlxgdWgkhg8mAJes27/7tg7j+SaH/tQgKdnpE8/OGS2BYu4XzB3HOe56W1C0Pwi8bBui7lgY8z9heEUb1kuPs+Bz9KEf21C3fgW42zpWhZKCnfYtMDl8SXgV9z5m7RWobt5RBoV3xbgI8BWzyNbRobvS5p32V5b+X4iPUVl8Rny2pGQRiZdq+QgOwAPvfmdgFDVFIHFX8r08eAH7xlLqovWBMbB8xxSdxWzg4YXgMuAAvVfpd5SVmjkluveyOzVvXuG7eW/aKM78oybsgk4JLYpHSeSvE94C8dNk6JQKsMlPAKsFHX1rwel3S3SNDm08sDSYvyoFrhWK+YN6cOJL8B3yvhLCTv6IRkFTLTJXFHrwgYgjCaBnylFtulw0mb5LjTO5KZ13Mt1trZA0Y0K/F6fCgNwsg0YQ2wBLB2XYROtd4PXBIXqWn5BFJEmpSE6WP5MZ2Id7sk9mW6D/9v/AtQkuWXb3U5sQAAAABJRU5ErkJggg=="
};
  const cache = {};
  const byCommand = {
    openNoteInNewWindow: 'window-restore',
    startExternalEditing: 'pen',
    stopExternalEditing: 'pen',
    setTags: 'tags',
    toggleNoteType: 'exchange-alt',
    moveToFolder: 'folder',
    duplicateNote: 'copy',
    duplicateNoteWithoutImages: 'image-off',
    deleteNote: 'trash-alt',
    convertNoteToMarkdown: 'file-code',
    showShareNoteDialog: 'share',
    exportPdf: 'file-pdf',
    restoreNote: 'undo',
    permanentlyDeleteNote: 'times',
    openContainingFolder: 'folder-open',
  };
  const byLabel = {
    'Switch to note type': 'file-alt',
    'Switch to to-do type': 'check-square',
    'Copy Markdown link': 'link',
    'Copy external link': 'external-link-alt',
    'Export': 'file-export',
    'Toggle note confidential status': 'lock',
    '切换为笔记类型': 'file-alt',
    '切换为待办类型': 'check-square',
    '复制 Markdown 链接': 'link',
    '复制外部链接地址': 'external-link-alt',
    '导出': 'file-export',
    '切换笔记保密状态': 'lock',
    "Open...": "external-link-alt",
    "打开……": "external-link-alt",
    "Open in new window": "window-restore",
    "在新窗口打开": "window-restore",
    "Save as...": "save",
    "另存为……": "save",
    "Save as SVG": "file-image",
    "另存为 SVG": "file-image",
    "Save as PNG": "file-image",
    "另存为 PNG": "file-image",
    "Reveal file in folder": "folder-open",
    "在文件夹中展示文件": "folder-open",
    "Recognize handwritten image": "robot",
    "识别手写内容": "robot",
    "View OCR text": "file-alt",
    "查看 OCR 文本": "file-alt",
    "Create accessible document": "universal-access",
    "创建无障碍文档": "universal-access",
    "Copy path to clipboard": "clipboard",
    "复制路径到剪贴板": "clipboard",
    "Copy image": "copy",
    "复制图片": "copy",
    "Copy Link Address": "link",
    "复制链接地址": "link",
    "Cut": "cut",
    "剪切": "cut",
    "Copy": "copy",
    "复制": "copy",
    "Paste": "paste",
    "粘贴": "paste",
    "Paste as text": "file-alt",
    "粘贴为文本": "file-alt",
    "Paste as Markdown": "file-code",
    "粘贴为 Markdown": "file-code",
    "Edit": "pen",
    "编辑": "pen",
    "Rotate left 90°": "undo",
    "向左旋转 90°": "undo",
    "Rotate right 90°": "redo",
    "向右旋转 90°": "redo",
    "Add to dictionary": "book",
    "添加到字典": "book",
    "Ignore": "times",
    "忽略": "times",
  };
  const getIcon = (name) => {
    if (!name || !data[name]) return null;
    if (cache[name]) return cache[name];
    try {
      const remote = require('@electron/remote');
      const icon = remote.nativeImage.createFromDataURL(data[name]);
      // Native right-click menus render icons at the image's natural size.
      // Keep the source art at 32px but display at Chrome's native-menu size.
      cache[name] = icon.resize({ width: 16, height: 16, quality: 'best' });
      return cache[name];
    } catch (e) {
      return null;
    }
  };
  const apply = (menu) => {
    if (!menu || !menu.items) return menu;
    for (const item of menu.items) {
      if (!item || item.type === 'separator') continue;
      const iconName = (item.id && byCommand[item.id]) || byLabel[item.label] || null;
      if (iconName) {
        const img = getIcon(iconName);
        if (img) item.icon = img;
      }
      if (item.submenu) apply(item.submenu);
    }
    return menu;
  };
  window.__joplinApplyMenuIcons = apply;
})();
